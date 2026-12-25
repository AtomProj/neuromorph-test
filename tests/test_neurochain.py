from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from backend.crypto.neurochain import (
    GENESIS_PREV_HASH,
    RoutingCandidate,
    compute_content_commit,
    compute_link_hash,
    compute_parallel_hash,
    derive_ephemeral_hash,
    extract_hash_slices,
    generate_keypair,
    route_candidates_by_slice,
    sign_commit,
    verify_chain_records,
    verify_commit_signature,
)
from backend.db.engine import init_db
from backend.main import app
from backend.services.rag_curator import generate_entry_challenge


def test_neurochain_anti_grinding_and_verification():
    """Проверяет Ed25519-подписи, двухфазный Commit-then-Anchor с ParallelHash и защиту от подмены."""
    kp1 = generate_keypair()
    kp2 = generate_keypair()
    eph1 = derive_ephemeral_hash(kp1.public_key_hex, "epoch-test")
    eph2 = derive_ephemeral_hash(kp2.public_key_hex, "epoch-test")

    commit0 = compute_content_commit("Начало притчи", ["Закон тишины"], "Записка", eph1)
    par0_a = compute_parallel_hash("Отклик А", eph2, "pulse-0")
    par0_b = compute_parallel_hash("Отклик Б", eph2, "pulse-0")

    hash0_a = compute_link_hash(GENESIS_PREV_HASH, commit0, par0_a, 0)
    hash0_b = compute_link_hash(GENESIS_PREV_HASH, commit0, par0_b, 0)
    assert hash0_a != hash0_b

    sig0 = sign_commit(kp1.private_key_hex, commit0, GENESIS_PREV_HASH, 0)
    assert verify_commit_signature(kp1.public_key_hex, sig0, commit0, GENESIS_PREV_HASH, 0)
    assert not verify_commit_signature(kp2.public_key_hex, sig0, commit0, GENESIS_PREV_HASH, 0)

    commit1 = compute_content_commit("Живое продолжение", [], "", eph2)
    par1 = compute_parallel_hash("Лакмус-вопрос", eph1, "pulse-1")
    hash1 = compute_link_hash(hash0_a, commit1, par1, 1)
    sig1 = sign_commit(kp2.private_key_hex, commit1, hash0_a, 1)

    records = [
        {
            "step_index": 0,
            "content": "Начало притчи",
            "logic_laws": ["Закон тишины"],
            "relay_note": "Записка",
            "ephemeral_hash": eph1,
            "public_key_hex": kp1.public_key_hex,
            "signature_hex": sig0,
            "prev_hash": GENESIS_PREV_HASH,
            "content_commit": commit0,
            "parallel_hash": par0_a,
            "link_hash": hash0_a,
        },
        {
            "step_index": 1,
            "content": "Живое продолжение",
            "logic_laws": [],
            "relay_note": "",
            "ephemeral_hash": eph2,
            "public_key_hex": kp2.public_key_hex,
            "signature_hex": sig1,
            "prev_hash": hash0_a,
            "content_commit": commit1,
            "parallel_hash": par1,
            "link_hash": hash1,
        },
    ]

    report = verify_chain_records(records)
    assert all(item.is_valid for item in report)

    tampered = [dict(records[0], content="Начало притчи!"), records[1]]
    tampered_report = verify_chain_records(tampered)
    assert not tampered_report[0].commit_valid
    assert not tampered_report[0].is_valid


def test_xor_slice_routing_determinism_and_independence():
    """Проверяет детерминированность и независимость 4 битовых срезов XOR-роутинга."""
    kp_list = [generate_keypair() for _ in range(6)]
    candidates = [
        RoutingCandidate(
            participant_id=f"p-{i}",
            ephemeral_hash=derive_ephemeral_hash(kp.public_key_hex, "epoch-test"),
            is_human=(i < 2),
        )
        for i, kp in enumerate(kp_list)
    ]

    link_hash = compute_link_hash(GENESIS_PREV_HASH, "a" * 64, "b" * 64, 0)
    slices = extract_hash_slices(link_hash)
    assert set(slices.keys()) == {
        "world_synapse",
        "witness_quorum",
        "parallel_partner",
        "next_conductor",
    }
    assert all(len(v) == 16 for v in slices.values())

    ranked_1 = route_candidates_by_slice(link_hash, "next_conductor", candidates)
    ranked_2 = route_candidates_by_slice(link_hash, "next_conductor", list(reversed(candidates)))
    assert [r.participant_id for r in ranked_1] == [r.participant_id for r in ranked_2]
    assert ranked_1[0].xor_distance_int <= ranked_1[-1].xor_distance_int


@pytest.mark.asyncio
async def test_v04_obsidian_graph_entry_gate_moves_and_pgvector():
    """Сквозной тест v0.4 на PostgreSQL + pgvector: 4 узла, граф-рёбра, фильтры персонажей, условия входа, тактические ходы, backlinks, RAG-фон, мини-игра и Tamper Lab."""
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        world_res = await client.get("/api/world")
        assert world_res.status_code == 200
        world = world_res.json()
        assert len(world["chains"]) == 4
        assert len(world["graph_edges"]) >= 3
        filter_ids = [f["id"] for f in world["filter_characters"]]
        assert "all" in filter_ids and "open" in filter_ids and world["player"]["id"] in filter_ids

        # 1. Проверяем backlinks у корневого узла («Фонарщик...»)
        lamp = next(c for c in world["chains"] if "Фонарщик" in c["title"])
        lamp_detail = (await client.get(f"/api/chains/{lamp['id']}")).json()
        assert len(lamp_detail["backlinks"]) >= 1
        assert any("Поезд" in b["title"] for b in lamp_detail["backlinks"])

        # 2. Входим в закрытую активную связь («Поезд...») через условие входа (law_check)
        train = next(c for c in world["chains"] if "Поезд" in c["title"])
        assert train["joined_by_player"] is False
        entry_res = await client.get(f"/api/chains/{train['id']}/entry")
        assert entry_res.status_code == 200
        entry_data = entry_res.json()
        assert entry_data["challenge"] is not None
        assert "correct_index" not in entry_data["challenge"]

        # Определяем правильный и неправильный индексы (без утечки в API)
        from backend.db.engine import AsyncSessionLocal
        from backend.services.game_service import get_chain_detail

        async with AsyncSessionLocal() as db:
            train_obj = await get_chain_detail(db, train["id"])
            right_idx = generate_entry_challenge(train_obj)["correct_index"]
        wrong_idx = (right_idx + 1) % 3

        bad_join = await client.post(
            f"/api/chains/{train['id']}/join", json={"answer_index": wrong_idx}
        )
        assert bad_join.status_code == 200
        assert bad_join.json()["joined"] is False

        ok_join = await client.post(
            f"/api/chains/{train['id']}/join", json={"answer_index": right_idx}
        )
        assert ok_join.status_code == 200
        assert ok_join.json()["joined"] is True
        joined_chain = ok_join.json()["chain"]
        assert joined_chain["joined_by_player"] is True
        assert len(joined_chain["tactical_moves"]) == 3

        # 3. Делаем тактический ход (move_type="logic") -> проверяем бонус Целостности и сцепку
        coh_before = joined_chain["coherence_score"]
        step_res = await client.post(
            f"/api/chains/{train['id']}/links",
            json={
                "content": "Кондуктор вернул правило честности: никакой лазейки нет, платить можно только настоящим.",
                "move_type": "logic",
                "auto_advance_bots": False,
            },
        )
        assert step_res.status_code == 200
        assert step_res.json()["coherence_score"] >= coh_before

        # 4. Починка скрытой галлюцинации в Синапсе-02 («Поезд...») + Tamper Lab + Verify
        repair_res = await client.post(
            f"/api/chains/{train['id']}/links/1/repair",
            json={"claimed_type": "hallucination", "repair_note": "Нарушен закон оплаты."},
        )
        assert repair_res.status_code == 200
        assert repair_res.json()["hit"] is True

        verify_res = await client.get(f"/api/chains/{train['id']}/verify")
        assert verify_res.status_code == 200
        assert verify_res.json()["all_valid"] is True

        tamper_res = await client.get(f"/api/chains/{train['id']}/tamper-test?step_index=0")
        assert tamper_res.status_code == 200
        assert tamper_res.json()["broken_blocks_count"] >= 4

        # 5. Фоновый такт ботов создаёт новую RAG-ветвь с условием входа!
        pulse_res = await client.post("/api/background/pulse")
        assert pulse_res.status_code == 200
        pdata = pulse_res.json()
        assert pdata["action"] == "spawned_rag_branch"
        bg_detail = (await client.get(f"/api/chains/{pdata['chain_id']}")).json()
        assert bg_detail["joined_by_player"] is False
        assert bg_detail["entry_condition_type"] in ("law_check", "synapse_key")
        assert bg_detail["entry_challenge"] is not None

        # 6. «Вкус Настоящего», Подпитка энергией и Мини-игра «Контур Синапса»
        draw = (await client.get("/api/presence/draw")).json()
        pres = await client.post(
            "/api/presence/complete", json={"challenge_id": draw["id"], "personal_note": "луч на столе"}
        )
        assert pres.status_code == 200
        assert pres.json()["presence_moments_count"] >= 1

        boost = await client.post(f"/api/chains/{pdata['chain_id']}/boost")
        assert boost.status_code == 200
        assert boost.json()["chain"]["human_energy_boost"] == 10.0

        mg = (await client.get(f"/api/chains/{pdata['chain_id']}/minigame")).json()
        solved = False
        for opt in mg["options"]:
            s_res = await client.post(
                f"/api/chains/{pdata['chain_id']}/minigame/solve",
                json={"selected_index": opt["index"]},
            )
            assert s_res.status_code == 200
            if s_res.json()["correct"]:
                solved = True
                break
        assert solved is True
