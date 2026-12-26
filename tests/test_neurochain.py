from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from backend.crypto.neurochain import (
    GENESIS_PREV_HASH,
    RoutingCandidate,
    compute_consensus_root,
    compute_content_commit,
    compute_link_hash,
    compute_parallel_hash,
    derive_ephemeral_hash,
    extract_hash_slices,
    generate_keypair,
    route_candidates_by_slice,
    sign_commit,
    sign_consensus_attestation,
    verify_chain_records,
    verify_commit_signature,
    verify_consensus_attestation,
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


def test_consensus_v2_attestations_and_tamper_detection():
    """Проверяет многосторонний консенсус 3/3 (NM_LINK_V2) и обнаружение подмены аттестации."""
    author = generate_keypair()
    res_kp = generate_keypair()
    aud_kp = generate_keypair()
    wit_kp = generate_keypair()

    eph_author = derive_ephemeral_hash(author.public_key_hex, "epoch-v5")
    eph_par = derive_ephemeral_hash(res_kp.public_key_hex, "epoch-v5")

    commit = compute_content_commit("Звено консенсуса", ["Правило"], "Заметка", eph_author)
    par_hash = compute_parallel_hash("Параллельный отклик", eph_par, "pulse-v5")

    def mk_att(kp, role, label, verdict="approve"):
        sig = sign_consensus_attestation(kp.private_key_hex, commit, par_hash, role, verdict)
        assert verify_consensus_attestation(kp.public_key_hex, sig, commit, par_hash, role, verdict)
        return {
            "side_role": role,
            "side_label": label,
            "signer_ephemeral": derive_ephemeral_hash(kp.public_key_hex, "epoch-v5")[:16],
            "signer_public_key": kp.public_key_hex,
            "verdict": verdict,
            "signature_hex": sig,
        }

    atts = [
        mk_att(res_kp, "resonator", "Резонатор"),
        mk_att(aud_kp, "auditor", "Аудитор"),
        mk_att(wit_kp, "human_witness", "Живой Свидетель"),
    ]
    c_root = compute_consensus_root(atts)
    v2_hash = compute_link_hash(GENESIS_PREV_HASH, commit, par_hash, 0, consensus_root=c_root)
    v1_hash = compute_link_hash(GENESIS_PREV_HASH, commit, par_hash, 0)
    assert v2_hash != v1_hash

    author_sig = sign_commit(author.private_key_hex, commit, GENESIS_PREV_HASH, 0)
    rec = {
        "step_index": 0,
        "content": "Звено консенсуса",
        "logic_laws": ["Правило"],
        "relay_note": "Заметка",
        "ephemeral_hash": eph_author,
        "public_key_hex": author.public_key_hex,
        "signature_hex": author_sig,
        "prev_hash": GENESIS_PREV_HASH,
        "content_commit": commit,
        "parallel_hash": par_hash,
        "link_hash": v2_hash,
        "consensus_status": "finalized",
        "consensus_attestations": atts,
        "consensus_root": c_root,
    }
    report = verify_chain_records([rec])
    assert report[0].is_valid is True
    assert report[0].consensus_valid is True

    # Подменяем вердикт одной стороны — проверка консенсуса должна упасть
    bad_atts = [dict(atts[0]), dict(atts[1]), dict(atts[2], verdict="dispute")]
    bad_report = verify_chain_records([dict(rec, consensus_attestations=bad_atts)])
    assert bad_report[0].consensus_valid is False
    assert bad_report[0].is_valid is False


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
async def test_v05_consensus_arena_and_pgvector_world():
    """Сквозной тест v0.5 на PostgreSQL + pgvector: консенсус 2/3 -> спор/одобрение 3/3, Синапс-Арена, вход по ключу, backlinks, RAG-фон и Tamper Lab."""
    await init_db()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        health = (await client.get("/api/health")).json()
        assert health["version"] == "0.8.0"

        world_res = await client.get("/api/world")
        assert world_res.status_code == 200
        world = world_res.json()
        assert len(world["chains"]) == 4
        assert len(world["graph_edges"]) >= 3
        filter_ids = [f["id"] for f in world["filter_characters"]]
        assert "all" in filter_ids and "open" in filter_ids and world["player"]["id"] in filter_ids

        # 0. Узел 3 («Компас забытого обещания»): звено #1 должно ждать консенсуса 3-й стороны (2/3)
        compass = next(c for c in world["chains"] if "Компас" in c["title"])
        comp_detail = (await client.get(f"/api/chains/{compass['id']}")).json()
        pending_link = next(l for l in comp_detail["links"] if l["step_index"] == 1)
        assert pending_link["consensus_status"] == "pending_consensus"
        assert pending_link["consensus_signed_count"] == 2

        # Оспариваем саботаж ИИ до финализации -> должно заблокировать и поднять Целостность +15%
        coh_before_dispute = comp_detail["coherence_score"]
        dispute_res = await client.post(
            f"/api/chains/{compass['id']}/links/1/consensus",
            json={"verdict": "dispute", "note": "Обесценивание живого символа"},
        )
        assert dispute_res.status_code == 200
        disp_data = dispute_res.json()
        assert disp_data["status"] == "disputed"
        disp_link = next(l for l in disp_data["chain"]["links"] if l["step_index"] == 1)
        assert disp_link["is_repaired"] is True
        assert disp_data["chain"]["coherence_score"] >= coh_before_dispute

        # Продвигаем сеть -> новое звено бота приходит в pending_consensus (2/3), затем одобряем 3/3!
        new_pending = None
        for _ in range(3):
            adv_comp = (await client.post(f"/api/chains/{compass['id']}/advance")).json()
            new_pending = next((l for l in adv_comp["links"] if l["consensus_status"] == "pending_consensus"), None)
            if new_pending is not None or adv_comp["status"] != "active":
                break
        if new_pending is not None:
            approve_res = await client.post(
                f"/api/chains/{compass['id']}/links/{new_pending['step_index']}/consensus",
                json={"verdict": "approve"},
            )
            assert approve_res.status_code == 200
            assert approve_res.json()["status"] == "finalized"
        comp_verify = (await client.get(f"/api/chains/{compass['id']}/verify")).json()
        assert comp_verify["all_valid"] is True
        assert comp_verify["pending_count"] == 0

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

        # 3. Тактический ход + починка искажения + verify + tamper-test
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

        # 4. Фоновый такт ботов создаёт новую RAG-ветвь с условием входа
        pulse_res = await client.post("/api/background/pulse")
        assert pulse_res.status_code == 200
        pdata = pulse_res.json()
        assert pdata["action"] == "spawned_rag_branch"
        bg_detail = (await client.get(f"/api/chains/{pdata['chain_id']}")).json()
        assert bg_detail["joined_by_player"] is False
        assert bg_detail["entry_condition_type"] in ("law_check", "synapse_key")
        assert bg_detail["entry_challenge"] is not None

        # 5. «Вкус Настоящего», Подпитка энергией и Мини-игра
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

        # 6. «Синапс-Арена»: запись победы начисляет реальные Импульсы, Резонанс и Репутацию
        w_before = (await client.get("/api/world")).json()["player"]
        arena_res = await client.post(
            "/api/arena/complete",
            json={"won": True, "tasks_done": 5, "saboteurs_caught": 2, "coherence_left": 88.0},
        )
        assert arena_res.status_code == 200
        a_data = arena_res.json()
        assert a_data["player"]["impulse_balance"] > w_before["impulse_balance"]
        assert a_data["player"]["resonance_score"] > w_before["resonance_score"]
        assert a_data["player"]["reputation"]["guardian"] > w_before["reputation"]["guardian"]

    from backend.db.engine import engine
    await engine.dispose()


@pytest.mark.asyncio
async def test_v06_spheres_artifacts_and_progression():
    """Проверка v0.6: покрытие форматов сферами, прогресс нейрона, артефакты, импульс дня и уровни наград."""
    from backend.agents.archetypes import (
        INTEREST_SPHERES,
        STORY_FORMATS,
        STORY_FORMAT_TO_SPHERE,
    )
    from backend.db.engine import engine

    assert len(INTEREST_SPHERES) == 6
    for fmt_id in STORY_FORMATS:
        assert fmt_id in STORY_FORMAT_TO_SPHERE

    await engine.dispose()
    try:
        await init_db()
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.get("/api/world")
            assert res.status_code == 200
            world = res.json()

            assert len(world["spheres"]) == 6
            assert any(s["id"] == "stories" and not s["coming_soon"] for s in world["spheres"])
            assert any(s["id"] == "visual" and s["coming_soon"] for s in world["spheres"])

            player = world["player"]
            assert player["level"] >= 1
            assert player["xp"] >= 0
            assert player["next_level_xp"] > player["xp"]
            assert isinstance(player["finalized_artifacts"], list)
            assert len(player["finalized_artifacts"]) >= 1
            assert "link_hash" in player["finalized_artifacts"][0]

            stats = world["network_stats"]
            assert 5 <= stats["awakening_pct"] <= 100
            assert stats["finalized_blocks"] >= 1

            daily = world["daily_impulse"]
            assert {"title", "prompt", "progress", "target"} <= set(daily.keys())

            rewards = world["rewards_preview"]
            assert len(rewards) == 3
            ozon = next(r for r in rewards if r["id"] == "ozon_cert")
            assert ozon["status"] == "planned"
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_v07_echo_bridge_paradox_and_arena_chain_link():
    """Сквозной тест v0.7: сервис «Эхо-Мост» (слепые капсулы, сокрытие/вскрытие ИИ, Парадокс-Синтезатор -> узел Графа) и усиление узла победой в Арене."""
    from backend.db.engine import engine

    await engine.dispose()
    try:
        await init_db()
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Стартовые 3 слепые капсулы и пары творческого натяжения
            echo_res = await client.get("/api/echo/capsules")
            assert echo_res.status_code == 200
            echo = echo_res.json()
            assert len(echo["capsules"]) >= 3
            assert len(echo["paradox_pairs"]) >= 1
            first_cap = echo["capsules"][0]
            assert first_cap["status"] == "open"
            assert len(first_cap["rag_anchor_chains"]) == 2
            # Маски ИИ скрыты до вскрытия капсулы
            assert all("is_ai_disguised" not in r for r in first_cap["responses"])

            # 2. Создаём новую слепую капсулу и вкладываем слепой отклик человека
            create_res = await client.post(
                "/api/echo/capsules",
                json={
                    "title": "Как довести личную идею до первого релиза",
                    "dilemma_text": "Постоянно откладываю публикацию прототипа, потому что боюсь, что он покажется сырым.",
                    "desired_real_step": "Показать живой черновик одному человеку до вечера",
                    "sphere_id": "aid",
                },
            )
            assert create_res.status_code == 200
            created = create_res.json()["capsule"]
            assert len(created["rag_anchor_chains"]) == 2
            assert len(created["responses"]) == 3

            resp_res = await client.post(
                f"/api/echo/capsules/{created['id']}/respond",
                json={
                    "content": "Отправь черновик одному другу, которому доверяешь, и попроси назвать только одну живую деталь.",
                    "real_world_action": "Написать другу сегодня в 19:00 с одной ссылкой.",
                },
            )
            assert resp_res.status_code == 200
            updated_cap = resp_res.json()["capsule"]
            assert len(updated_cap["responses"]) == 4
            player_resp = next(r for r in updated_cap["responses"] if r["is_you"])

            # 3. Вскрываем маски и запечатываем капсулу -> победа человека и synthesis_hash
            other_ids = [r["id"] for r in updated_cap["responses"] if r["id"] != player_resp["id"]]
            resolve_res = await client.post(
                f"/api/echo/capsules/{created['id']}/resolve",
                json={
                    "chosen_response_id": player_resp["id"],
                    "suspected_ai_ids": other_ids[:2],
                    "real_step_commitment": "Покажу прототип другу сегодня вечером.",
                },
            )
            assert resolve_res.status_code == 200
            res_data = resolve_res.json()
            assert res_data["human_triumph"] is True
            assert len(res_data["synthesis_hash"]) == 64
            assert res_data["capsule"]["status"] == "sealed"
            assert all("is_ai_disguised" in r for r in res_data["capsule"]["responses"])

            # 4. Парадокс-Синтезатор сплавляет 2 цепочки в новый реальный узел-мост на Графе
            pair = echo["paradox_pairs"][0]
            forge_res = await client.post(
                "/api/echo/paradox-bridge",
                json={
                    "chain_a_id": pair["chain_a"]["id"],
                    "chain_b_id": pair["chain_b"]["id"],
                    "synthesis_title": pair["starter_title"],
                    "synthesis_content": pair["starter_draft"],
                    "real_step_law": pair["starter_law"],
                },
            )
            assert forge_res.status_code == 200
            bridge_id = forge_res.json()["bridge_chain_id"]
            bridge_detail = (await client.get(f"/api/chains/{bridge_id}")).json()
            assert bridge_detail["parent_chain_id"] == pair["chain_a"]["id"]
            assert bridge_detail["connected_chain_id"] == pair["chain_b"]["id"]

            # 5. Победа в Синапс-Арене с chain_id и уликами реально усиливает узел в БД
            energy_before = bridge_detail["human_energy_boost"]
            tasks_before = bridge_detail["tasks_completed"]
            arena_res = await client.post(
                "/api/arena/complete",
                json={
                    "won": True,
                    "tasks_done": 5,
                    "saboteurs_caught": 2,
                    "coherence_left": 92.0,
                    "chain_id": bridge_id,
                    "evidence_collected": 3,
                },
            )
            assert arena_res.status_code == 200
            a_data = arena_res.json()
            assert a_data["boosted_chain"]["id"] == bridge_id
            assert a_data["boosted_chain"]["human_energy_boost"] == energy_before + 8.0
            assert a_data["boosted_chain"]["tasks_completed"] == tasks_before + 1

            # 6. v0.8 «Эхо из Будущего»: подтверждение реального шага + единая галерея артефактов
            future_res = await client.post(
                f"/api/echo/capsules/{created['id']}/future-echo",
                json={"reflection": "Показал прототип другу и получил два ценных совета по делу."},
            )
            assert future_res.status_code == 200
            f_data = future_res.json()
            assert len(f_data["future_echo_hash"]) == 64
            assert f_data["capsule"]["future_echo_done"] is True
            assert "Показал прототип" in f_data["capsule"]["future_echo_reflection"]

            # Повторное подтверждение не допускается (400)
            dup_res = await client.post(
                f"/api/echo/capsules/{created['id']}/future-echo",
                json={"reflection": "Повторная попытка подтверждения реального шага."},
            )
            assert dup_res.status_code == 400

            world_after = (await client.get("/api/world")).json()
            assert world_after["network_stats"]["future_echo_count"] >= 1
            artifacts = world_after["player"]["finalized_artifacts"]
            assert any(a.get("kind") == "echo_synthesis" for a in artifacts)
            assert any(a.get("kind") == "chain_block" for a in artifacts)
    finally:
        await engine.dispose()


