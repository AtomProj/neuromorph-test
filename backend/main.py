from __future__ import annotations

import asyncio
from datetime import date
import random
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.agents.archetypes import (
    BOT_ARCHETYPES,
    HUMAN_ROLES,
    INTERACTIVE_STARTERS,
    INTEREST_SPHERES,
    SPHERE_BY_ID,
    STORY_FORMATS,
    STORY_FORMAT_TO_SPHERE,
)
from backend.config import settings
from backend.db.engine import AsyncSessionLocal, get_db, init_db
from backend.db.models import BotTactic, ChainLink, EchoCapsule, Participant, StoryChain
from backend.services.echo_bridge_service import (
    add_echo_response,
    confirm_future_echo,
    create_echo_capsule,
    ensure_seed_echo_capsules,
    forge_paradox_bridge,
    list_echo_state,
    resolve_echo_capsule,
)
from backend.services.game_service import (
    advance_single_network_step,
    attempt_join_chain,
    attest_pending_link,
    boost_chain_energy,
    build_quick_prompts_for_chain,
    complete_presence_challenge,
    create_spark_chain,
    ensure_bootstrap_world,
    get_chain_detail,
    get_chain_minigame,
    record_arena_result,
    repair_link_distortion,
    run_background_bot_pulse,
    set_player_role,
    simulate_tamper_test,
    solve_chain_minigame,
    submit_human_step,
    submit_resonance_vote,
    toggle_trust_link,
    verify_chain_integrity,
)
from backend.services.rag_curator import (
    PRESENCE_CHALLENGES,
    generate_entry_challenge,
    generate_tactical_move_cards,
)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend_dist"

# Состояние автономного фонового пульса живой нейросети
background_state: dict[str, Any] = {
    "enabled": True,
    "interval_sec": 25,
    "ticks": 0,
    "last_event": "Ожидание такта",
}


async def _background_neural_heartbeat() -> None:
    """Фоновый цикл строительства блокчейна NeuroChain и RAG-ветвлений автономными ботами."""
    while True:
        await asyncio.sleep(background_state["interval_sec"])
        if not background_state["enabled"]:
            continue
        try:
            async with AsyncSessionLocal() as db:
                res = await run_background_bot_pulse(db, manual=False)
                background_state["ticks"] += 1
                background_state["last_event"] = res.get("message", "Фоновый такт выполнен.")
        except Exception as exc:
            background_state["last_event"] = f"Пауза фонового такта: {exc}"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as db:
        await ensure_bootstrap_world(db)
        await ensure_seed_echo_capsules(db)
    task = asyncio.create_task(_background_neural_heartbeat())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="NeuroMorph API",
    description="Живая органическая нейросеть: Obsidian-граф, консенсус 3/3, тактическая Синапс-Арена, Эхо-Мост (Фаза 2) и pgvector RAG",
    version="0.8.0",
    lifespan=lifespan,
)

if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


# --- Schemas ---


class SetRoleRequest(BaseModel):
    role_id: str


class JoinChainRequest(BaseModel):
    answer_index: int | None = None


class ConsensusAttestRequest(BaseModel):
    verdict: Literal["approve", "dispute"]
    note: str = Field(default="", max_length=300)


class ArenaCompleteRequest(BaseModel):
    won: bool
    tasks_done: int = Field(default=0, ge=0)
    saboteurs_caught: int = Field(default=0, ge=0)
    coherence_left: float = Field(default=100.0, ge=0, le=100)
    chain_id: str | None = None
    evidence_collected: int = Field(default=0, ge=0)


class CreateEchoCapsuleRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    dilemma_text: str = Field(..., min_length=15, max_length=2500)
    desired_real_step: str = Field(default="", max_length=260)
    sphere_id: str = Field(default="aid")


class AddEchoResponseRequest(BaseModel):
    content: str = Field(..., min_length=12, max_length=2500)
    real_world_action: str = Field(default="", max_length=260)


class ResolveEchoCapsuleRequest(BaseModel):
    chosen_response_id: str
    suspected_ai_ids: list[str] = Field(default_factory=list)
    real_step_commitment: str = Field(default="", max_length=400)


class ForgeParadoxBridgeRequest(BaseModel):
    chain_a_id: str
    chain_b_id: str
    synthesis_title: str = Field(..., min_length=3, max_length=160)
    synthesis_content: str = Field(..., min_length=20, max_length=3500)
    real_step_law: str = Field(default="", max_length=280)


class FutureEchoRequest(BaseModel):
    reflection: str = Field(..., min_length=8, max_length=1200)


class CreateSparkRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    story_format: str = Field(default="parable")
    range_spec: str = Field(default="", max_length=240)
    content: str = Field(..., min_length=20, max_length=4000)
    logic_laws: list[str] = Field(default_factory=list)
    relay_note: str = Field(default="", max_length=400)
    target_length: int = Field(default=5, ge=3, le=7)
    auto_advance_bots: bool = Field(default=True)


class SubmitLinkRequest(BaseModel):
    content: str = Field(..., min_length=15, max_length=4000)
    new_law: str | None = Field(default=None, max_length=300)
    relay_note: str = Field(default="", max_length=400)
    parallel_whisper: str | None = Field(default=None, max_length=400)
    auto_advance_bots: bool = Field(default=True)
    move_type: str = Field(default="custom")


class RepairLinkRequest(BaseModel):
    claimed_type: str = Field(default="hallucination")
    repair_note: str = Field(default="", max_length=400)


class ResonanceVoteRequest(BaseModel):
    suspected_ai_steps: list[int] = Field(default_factory=list)
    best_human_step: int = Field(..., ge=0)
    reasoning_note: str = Field(default="", max_length=600)


class CompletePresenceRequest(BaseModel):
    challenge_id: str
    personal_note: str = Field(default="", max_length=500)


class SolveMinigameRequest(BaseModel):
    selected_index: int = Field(..., ge=0, le=3)


class BackgroundToggleRequest(BaseModel):
    enabled: bool


# --- Serializers ---


def serialize_link(link: ChainLink, revealed: bool, primary_player_id: str) -> dict[str, Any]:
    is_you = link.author_id == primary_player_id
    show_distortion = revealed or link.is_repaired
    base: dict[str, Any] = {
        "id": link.id,
        "step_index": link.step_index,
        "mask_label": link.mask_label,
        "role": link.role,
        "is_you": is_you,
        "author_ephemeral_hash": link.author_ephemeral_hash,
        "content": link.content,
        "logic_laws": link.logic_laws or [],
        "relay_note": link.relay_note or "",
        "trust_count": link.trust_count,
        "trusted_by_player": link.trusted_by_player,
        "is_repaired": link.is_repaired,
        "repair_note": link.repair_note or "",
        "is_quarantined": link.is_quarantined,
        "revealed_distortion": (
            {"type": link.distortion_type, "clue": link.distortion_clue}
            if (show_distortion and link.distortion_type != "none")
            else None
        ),
        "parallel_role": link.parallel_role,
        "parallel_ephemeral_hash": link.parallel_ephemeral_hash,
        "parallel_content": link.parallel_content,
        "consensus_status": getattr(link, "consensus_status", "finalized"),
        "consensus_root": getattr(link, "consensus_root", "") or "",
        "consensus_required": 3,
        "consensus_signed_count": len(getattr(link, "consensus_attestations", None) or []),
        "consensus_attestations": [
            {
                "side_role": a.get("side_role", ""),
                "side_label": a.get("side_label", ""),
                "signer_ephemeral": a.get("signer_ephemeral", ""),
                "verdict": a.get("verdict", "approve"),
                "signature_hex": a.get("signature_hex", ""),
            }
            for a in (getattr(link, "consensus_attestations", None) or [])
        ],
        "crypto": {
            "prev_hash": link.prev_hash,
            "content_commit": link.content_commit,
            "parallel_hash": link.parallel_hash,
            "link_hash": link.link_hash,
            "signature_hex": link.signature_hex,
            "routing_audit": link.routing_audit or {},
        },
        "created_at": link.created_at.isoformat() if link.created_at else None,
    }
    if revealed:
        arch_info = BOT_ARCHETYPES.get(link.author.archetype)
        base["revealed_author"] = {
            "display_name": link.author.display_name,
            "is_human": link.author.is_human,
            "archetype": link.author.archetype,
            "archetype_title": arch_info.title_ru if arch_info else "Живой человек",
            "public_key_hex": link.author.public_key_hex,
        }
        base["bot_scratchpad"] = link.bot_scratchpad
    else:
        base["revealed_author"] = None
        base["bot_scratchpad"] = None
    return base


def _sanitize_entry_challenge(chain: StoryChain) -> dict[str, Any]:
    raw = generate_entry_challenge(chain)
    return {k: v for k, v in raw.items() if k != "correct_index"}


def _compute_backlinks(chain: StoryChain, all_chains: list[StoryChain]) -> list[dict[str, Any]]:
    backlinks: list[dict[str, Any]] = []
    seen: set[str] = set()
    for other in all_chains:
        if other.id == chain.id or other.id in seen:
            continue
        kind: str | None = None
        if other.parent_chain_id == chain.id:
            kind = "branch"
        elif any(ref.get("chain_id") == chain.id for ref in (other.rag_context_refs or [])):
            kind = "rag"
        elif other.connected_chain_id == chain.id:
            kind = "synapse"
        if kind:
            seen.add(other.id)
            backlinks.append({"chain_id": other.id, "title": other.title, "kind": kind})
    return backlinks


def serialize_chain(
    chain: StoryChain,
    player: Participant,
    include_links: bool = True,
    all_chains: list[StoryChain] | None = None,
) -> dict[str, Any]:
    revealed = chain.status in ("awakened", "dormant")
    fmt = STORY_FORMATS.get(chain.story_format)
    sphere_id = STORY_FORMAT_TO_SPHERE.get(chain.story_format, "stories")
    sphere_label = SPHERE_BY_ID[sphere_id].label
    links = sorted(chain.links, key=lambda l: l.step_index) if chain.links else []
    primary_law = next(
        (law.strip() for l in links for law in (l.logic_laws or []) if law and law.strip()),
        fmt.default_law if fmt else "Честный шаг сильнее красивого шаблона.",
    )
    authored_by_player = any(l.author_id == player.id for l in links)
    player_participated = authored_by_player or bool(chain.joined_by_player)

    if revealed:
        revealed_participant_ids = sorted({l.author_id for l in links})
    else:
        revealed_participant_ids = [player.id] if player_participated else []

    data: dict[str, Any] = {
        "id": chain.id,
        "title": chain.title,
        "story_format": chain.story_format,
        "story_format_label": fmt.label if fmt else chain.story_format,
        "sphere_id": sphere_id,
        "sphere_label": sphere_label,
        "primary_law": primary_law,
        "range_spec": chain.range_spec,
        "target_length": chain.target_length,
        "current_length": len(links),
        "status": chain.status,
        "energy_field": chain.energy_field,
        "total_energy": round(chain.energy_field + chain.human_energy_boost, 1),
        "coherence_score": chain.coherence_score,
        "synchronicity_score": chain.synchronicity_score,
        "parent_chain_id": chain.parent_chain_id,
        "branch_depth": chain.branch_depth,
        "rag_context_refs": chain.rag_context_refs or [],
        "curator": {
            "originality": chain.curator_originality,
            "logic": chain.curator_logic,
            "engagement": chain.curator_engagement,
            "score": chain.curator_score,
            "note": chain.curator_note,
        },
        "human_energy_boost": chain.human_energy_boost,
        "human_boost_count": chain.human_boost_count,
        "created_by_bg_bot": chain.created_by_bg_bot,
        "tasks_completed": chain.tasks_completed,
        "entry_condition_type": chain.entry_condition_type,
        "entry_condition_label": chain.entry_condition_label,
        "joined_by_player": chain.joined_by_player,
        "player_participated": player_participated,
        "revealed_participant_ids": revealed_participant_ids,
        "human_victory": chain.human_victory,
        "detection_accuracy": chain.detection_accuracy,
        "human_resonance_won": chain.human_resonance_won,
        "pos_x": chain.pos_x,
        "pos_y": chain.pos_y,
        "connected_chain_id": chain.connected_chain_id,
        "created_at": chain.created_at.isoformat() if chain.created_at else None,
        "revealed": revealed,
    }
    if include_links:
        data["links"] = [serialize_link(l, revealed, player.id) for l in links]
        data["all_logic_laws"] = [law for l in links for law in (l.logic_laws or [])]
        data["votes_count"] = len(chain.votes or [])
        data["repaired_count"] = sum(1 for l in links if l.is_repaired)
        data["trust_total"] = sum(l.trust_count for l in links)
        data["quick_prompts"] = (
            build_quick_prompts_for_chain(chain, player.active_role)
            if (chain.status == "active" and chain.joined_by_player)
            else []
        )
        data["tactical_moves"] = (
            generate_tactical_move_cards(chain, player.active_role)
            if (chain.status == "active" and chain.joined_by_player)
            else []
        )
        data["entry_challenge"] = (
            _sanitize_entry_challenge(chain)
            if (chain.status == "active" and not chain.joined_by_player)
            else None
        )
        data["backlinks"] = _compute_backlinks(chain, all_chains or [])
    return data


# --- Routes ---


@app.get("/", include_in_schema=False)
async def serve_index():
    dist_index = FRONTEND_DIST / "index.html"
    if dist_index.exists():
        return FileResponse(str(dist_index))
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend not found")
    return FileResponse(str(index_path))


@app.get("/api/health")
async def health_check():
    return {
        "status": "alive",
        "app": settings.app_name,
        "version": "0.8.0",
        "llm_mode": settings.llm_mode,
        "epoch_id": settings.epoch_id,
    }


@app.get("/api/world")
async def get_world_state(
    sort_by: str = Query(default="curator"),
    db: AsyncSession = Depends(get_db),
):
    player = await ensure_bootstrap_world(db)
    chains_raw = (
        await db.execute(
            select(StoryChain)
            .options(selectinload(StoryChain.links))
            .order_by(StoryChain.created_at.desc())
        )
    ).scalars().all()

    if sort_by == "status":
        status_order = {"voting": 0, "active": 1, "awakened": 2, "dormant": 3}
        chains = sorted(chains_raw, key=lambda c: (status_order.get(c.status, 9), -c.curator_score))
    elif sort_by == "energy":
        chains = sorted(chains_raw, key=lambda c: -(c.energy_field + c.human_energy_boost))
    else:
        chains = sorted(chains_raw, key=lambda c: -(c.curator_score + c.human_energy_boost * 0.2))

    tactics = (
        await db.execute(select(BotTactic).order_by(BotTactic.times_observed.desc()))
    ).scalars().all()
    participants = (await db.execute(select(Participant))).scalars().all()
    participants_by_id = {p.id: p for p in participants}

    # Дедуплицированные направленные рёбра Obsidian-графа
    chain_ids = {c.id for c in chains}
    edges_map: dict[tuple[str, str], dict[str, Any]] = {}
    for c in chains:
        if c.parent_chain_id and c.parent_chain_id in chain_ids:
            key = (c.parent_chain_id, c.id)
            edges_map[key] = {
                "source": c.parent_chain_id,
                "target": c.id,
                "kind": "branch",
                "similarity": c.synchronicity_score,
            }
        for ref in c.rag_context_refs or []:
            ref_id = ref.get("chain_id")
            if ref_id and ref_id in chain_ids and ref_id != c.id:
                key = (ref_id, c.id)
                if key not in edges_map:
                    edges_map[key] = {
                        "source": ref_id,
                        "target": c.id,
                        "kind": "rag",
                        "similarity": float(ref.get("similarity_pct", 0.0)),
                    }
        if c.connected_chain_id and c.connected_chain_id in chain_ids and c.connected_chain_id != c.id:
            key = (c.connected_chain_id, c.id)
            if key not in edges_map:
                edges_map[key] = {
                    "source": c.connected_chain_id,
                    "target": c.id,
                    "kind": "synapse",
                    "similarity": c.synchronicity_score,
                }

    # Фильтры персонажей (только игрок + открытые связи + раскрытые участники завершённых цепей!)
    serialized_chains = [serialize_chain(c, player, include_links=False) for c in chains]
    my_count = sum(1 for sc in serialized_chains if sc["player_participated"])
    open_count = sum(
        1 for sc in serialized_chains if sc["status"] == "active" and not sc["joined_by_player"]
    )
    filter_characters: list[dict[str, Any]] = [
        {"id": "all", "label": "Все связи", "kind": "all", "count": len(serialized_chains)},
        {"id": player.id, "label": "Моё участие", "kind": "player", "count": my_count},
        {"id": "open", "label": "Открытые ко входу", "kind": "open", "count": open_count},
    ]

    revealed_counts: dict[str, int] = {}
    for sc in serialized_chains:
        if sc["revealed"]:
            for pid in sc["revealed_participant_ids"]:
                if pid != player.id:
                    revealed_counts[pid] = revealed_counts.get(pid, 0) + 1
    for pid, cnt in sorted(revealed_counts.items(), key=lambda kv: -kv[1]):
        p = participants_by_id.get(pid)
        if p:
            filter_characters.append(
                {
                    "id": p.id,
                    "label": p.display_name,
                    "kind": "human" if p.is_human else "ai",
                    "count": cnt,
                }
            )

    sphere_counts: dict[str, int] = {}
    for sc in serialized_chains:
        sid = sc["sphere_id"]
        sphere_counts[sid] = sphere_counts.get(sid, 0) + 1

    finalized_blocks = 0
    pending_blocks = 0
    artifact_candidates: list[tuple[int, dict[str, Any]]] = []
    for c in chains:
        fmt = STORY_FORMATS.get(c.story_format)
        sid = STORY_FORMAT_TO_SPHERE.get(c.story_format, "stories")
        for l in c.links or []:
            c_status = getattr(l, "consensus_status", "finalized")
            if c_status == "finalized":
                finalized_blocks += 1
                if l.link_hash:
                    sort_key = (1 if l.author_id == player.id else 0) * 10000 + l.step_index
                    artifact_candidates.append(
                        (
                            sort_key,
                            {
                                "kind": "chain_block",
                                "chain_id": c.id,
                                "chain_title": c.title,
                                "step_index": l.step_index,
                                "link_hash": l.link_hash,
                                "story_format_label": fmt.label if fmt else c.story_format,
                                "sphere_id": sid,
                                "mask_label": l.mask_label,
                                "is_you": l.author_id == player.id,
                            },
                        )
                    )
            elif c_status == "pending_consensus":
                pending_blocks += 1

    echo_rows = (await db.execute(select(EchoCapsule))).scalars().all()
    total_echo_capsules = len(echo_rows)
    sealed_echo_capsules = sum(1 for ec in echo_rows if ec.status == "sealed")
    future_echo_count = sum(1 for ec in echo_rows if getattr(ec, "future_echo_done", False))
    sphere_counts["aid"] = sphere_counts.get("aid", 0) + total_echo_capsules

    for ec in echo_rows:
        if ec.status == "sealed" and ec.synthesis_hash:
            artifact_candidates.append(
                (
                    25000 + (5000 if getattr(ec, "future_echo_done", False) else 0),
                    {
                        "kind": "echo_synthesis",
                        "chain_id": ec.id,
                        "chain_title": ec.title,
                        "step_index": 0,
                        "link_hash": ec.synthesis_hash,
                        "story_format_label": "Эхо-Синтез",
                        "sphere_id": ec.sphere_id,
                        "mask_label": "Эхо-Мост",
                        "is_you": True,
                    },
                )
            )

    artifact_candidates.sort(key=lambda item: -item[0])
    finalized_artifacts = [item[1] for item in artifact_candidates[:14]]

    awakened_chains = sum(1 for c in chains if c.status == "awakened")
    awakening_pct = max(
        5,
        min(
            100,
            round(
                (
                    (awakened_chains * 20)
                    + (finalized_blocks * 4)
                    + (sealed_echo_capsules * 8)
                    + (future_echo_count * 10)
                    + ((player.presence_moments_count or 0) * 6)
                )
                / 1.4
            ),
        ),
    )

    rep_sum = (
        (player.rep_architect or 0)
        + (player.rep_visionary or 0)
        + (player.rep_catalyst or 0)
        + (player.rep_guardian or 0)
    )
    xp = int(
        round(
            (player.resonance_score or 0) * 2
            + (player.impulse_balance or 0) * 5
            + rep_sum * 18
            + (player.presence_moments_count or 0) * 25
        )
    )
    level = 1 + xp // 120
    level_titles = [
        "Искра",
        "Синапс",
        "Проводник",
        "Резонатор",
        "Архитектор Поля",
        "Живой Узел",
    ]
    daily_pool = [
        {
            "title": "Живой свидетель консенсуса",
            "prompt": "Проверь открытый блок 2/3 или найди неточность в свежей цепи историй.",
            "target": 3,
            "progress": min(3, finalized_blocks),
        },
        {
            "title": "Вкус настоящего",
            "prompt": "Выполни одну практику присутствия и вплети реальное наблюдение в нейросеть.",
            "target": 2,
            "progress": min(2, player.presence_moments_count or 0),
        },
        {
            "title": "Голос против шаблона",
            "prompt": "Добавь звено или раскрой маскировку ИИ в любой ветке поля сегодня.",
            "target": 5,
            "progress": min(5, finalized_blocks),
        },
    ]
    daily_impulse = daily_pool[date.today().toordinal() % len(daily_pool)]

    rewards_preview = [
        {
            "id": "artifact",
            "title": "Артефакт запечатанного блока",
            "status": "active",
            "badge": "Доступно сейчас",
            "detail": "Уникальный SVG-образ и WebAudio-мелодия из link_hash при консенсусе 3/3.",
        },
        {
            "id": "season_relic",
            "title": "Редкие реликвии сезона и титулы",
            "status": "upcoming",
            "badge": "v0.7",
            "detail": "Сезонные палитры графа, лиги резонанса и коллекционные знаки живого нейрона.",
        },
        {
            "id": "ozon_cert",
            "title": "Электронный сертификат Ozon",
            "status": "planned",
            "badge": "Фаза 2 · Планируется",
            "detail": "Реальное вознаграждение за лучший блок недели после запуска правил акции, закупки пула от юрлица и антифрод-верификации 3/3 (без фейковых промокодов).",
        },
    ]

    return {
        "epoch_id": settings.epoch_id,
        "llm_mode": settings.llm_mode,
        "background_pulse": background_state,
        "player": {
            "id": player.id,
            "display_name": player.display_name,
            "active_role": player.active_role,
            "ephemeral_hash": player.ephemeral_hash,
            "public_key_hex": player.public_key_hex,
            "impulse_balance": player.impulse_balance,
            "resonance_score": player.resonance_score,
            "presence_moments_count": player.presence_moments_count,
            "xp": xp,
            "level": level,
            "level_title": level_titles[min(level - 1, len(level_titles) - 1)],
            "level_progress_pct": round((xp % 120) / 120 * 100),
            "next_level_xp": ((xp // 120) + 1) * 120,
            "finalized_artifacts": finalized_artifacts,
            "reputation": {
                "architect": player.rep_architect,
                "visionary": player.rep_visionary,
                "catalyst": player.rep_catalyst,
                "guardian": player.rep_guardian,
            },
        },
        "spheres": [
            {
                "id": s.id,
                "label": s.label,
                "tagline": s.tagline,
                "coming_soon": s.coming_soon,
                "count": sphere_counts.get(s.id, 0),
            }
            for s in INTEREST_SPHERES
        ],
        "daily_impulse": daily_impulse,
        "rewards_preview": rewards_preview,
        "human_roles": [
            {
                "id": r.id,
                "label": r.label,
                "tagline": r.tagline,
                "description": r.description,
                "power_hint": r.power_hint,
            }
            for r in HUMAN_ROLES.values()
        ],
        "interactive_starters": [
            {
                "id": s.id,
                "title": s.title,
                "story_format": s.story_format,
                "range_spec": s.range_spec,
                "content": s.content,
                "logic_law": s.logic_law,
                "relay_note": s.relay_note,
                "vibe": s.vibe,
            }
            for s in INTERACTIVE_STARTERS
        ],
        "presence_challenges": [
            {
                "id": c.id,
                "category": c.category,
                "title": c.title,
                "action_prompt": c.action_prompt,
                "weave_template": c.weave_template,
            }
            for c in PRESENCE_CHALLENGES
        ],
        "network_stats": {
            "total_chains": len(chains),
            "awakened_chains": awakened_chains,
            "active_chains": sum(1 for c in chains if c.status in ("active", "voting")),
            "dormant_chains": sum(1 for c in chains if c.status == "dormant"),
            "rag_branches": sum(1 for c in chains if c.parent_chain_id is not None),
            "total_energy": round(sum(c.energy_field + c.human_energy_boost for c in chains), 1),
            "ai_agents_online": sum(1 for p in participants if not p.is_human),
            "tactics_learned": len(tactics),
            "finalized_blocks": finalized_blocks,
            "pending_blocks": pending_blocks,
            "total_echo_capsules": total_echo_capsules,
            "sealed_echo_capsules": sealed_echo_capsules,
            "future_echo_count": future_echo_count,
            "awakening_pct": awakening_pct,
            "awakening_goal_label": "Пробуждение Сезона I",
        },
        "formats": [
            {
                "id": f.id,
                "label": f.label,
                "description": f.description,
                "default_range": f.default_range,
                "default_law": f.default_law,
            }
            for f in STORY_FORMATS.values()
        ],
        "chains": serialized_chains,
        "graph_edges": list(edges_map.values()),
        "filter_characters": filter_characters,
        "tactics": [
            {
                "pattern_name": t.pattern_name,
                "observation": t.observation,
                "counter_strategy": t.counter_strategy,
                "times_observed": t.times_observed,
            }
            for t in tactics[:8]
        ],
    }


@app.post("/api/player/role")
async def api_set_role(payload: SetRoleRequest, db: AsyncSession = Depends(get_db)):
    try:
        player = await set_player_role(db, payload.role_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"active_role": player.active_role}


# --- «Вкус Настоящего» ---


@app.get("/api/presence/draw")
async def api_draw_presence():
    pick = random.choice(PRESENCE_CHALLENGES)
    return {
        "id": pick.id,
        "category": pick.category,
        "title": pick.title,
        "action_prompt": pick.action_prompt,
        "weave_template": pick.weave_template,
    }


@app.post("/api/presence/complete")
async def api_complete_presence(
    payload: CompletePresenceRequest, db: AsyncSession = Depends(get_db)
):
    return await complete_presence_challenge(
        db, challenge_id=payload.challenge_id, personal_note=payload.personal_note
    )


# --- Фоновый Пульс Живой Нейросети ---


@app.post("/api/background/pulse")
async def api_trigger_background_pulse(db: AsyncSession = Depends(get_db)):
    res = await run_background_bot_pulse(db, manual=True)
    background_state["ticks"] += 1
    background_state["last_event"] = res.get("message", "Фоновый такт выполнен.")
    return {**res, "background_pulse": background_state}


@app.post("/api/background/toggle")
async def api_toggle_background(payload: BackgroundToggleRequest):
    background_state["enabled"] = payload.enabled
    background_state["last_event"] = (
        "Автономный фоновый пульс активен — боты продолжают растить NeuroChain и ветви RAG."
        if payload.enabled
        else "Автономный фоновый пульс на паузе (можно запускать вручную)."
    )
    return {"background_pulse": background_state}


# --- Цепочки, RAG, Куратор, Энергия и Мини-игры ---


async def _load_all_chains_for_backlinks(db: AsyncSession) -> list[StoryChain]:
    return list((await db.execute(select(StoryChain))).scalars().all())


@app.get("/api/chains/{chain_id}")
async def api_get_chain(chain_id: str, db: AsyncSession = Depends(get_db)):
    player = await ensure_bootstrap_world(db)
    try:
        chain = await get_chain_detail(db, chain_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return serialize_chain(chain, player, include_links=True, all_chains=all_chains)


@app.get("/api/chains/{chain_id}/entry")
async def api_get_entry_challenge(chain_id: str, db: AsyncSession = Depends(get_db)):
    await ensure_bootstrap_world(db)
    try:
        chain = await get_chain_detail(db, chain_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    return {
        "chain_id": chain.id,
        "joined_by_player": chain.joined_by_player,
        "entry_condition_type": chain.entry_condition_type,
        "entry_condition_label": chain.entry_condition_label,
        "challenge": None if chain.joined_by_player else _sanitize_entry_challenge(chain),
    }


@app.post("/api/chains/{chain_id}/join")
async def api_join_chain(
    chain_id: str, payload: JoinChainRequest, db: AsyncSession = Depends(get_db)
):
    player = await ensure_bootstrap_world(db)
    try:
        res = await attempt_join_chain(db, chain_id, answer_index=payload.answer_index)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "joined": res["joined"],
        "message": res["message"],
        "chain": serialize_chain(res["chain"], player, include_links=True, all_chains=all_chains),
    }


@app.post("/api/chains")
async def api_create_spark(payload: CreateSparkRequest, db: AsyncSession = Depends(get_db)):
    player = await ensure_bootstrap_world(db)
    chain = await create_spark_chain(
        db,
        title=payload.title,
        story_format=payload.story_format,
        range_spec=payload.range_spec,
        content=payload.content,
        logic_laws=payload.logic_laws,
        relay_note=payload.relay_note,
        target_length=payload.target_length,
        auto_advance_bots=payload.auto_advance_bots,
    )
    all_chains = await _load_all_chains_for_backlinks(db)
    return serialize_chain(chain, player, include_links=True, all_chains=all_chains)


@app.post("/api/chains/{chain_id}/boost")
async def api_boost_chain(chain_id: str, db: AsyncSession = Depends(get_db)):
    player = await ensure_bootstrap_world(db)
    try:
        res = await boost_chain_energy(db, chain_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "message": res["message"],
        "chain": serialize_chain(res["chain"], player, include_links=True, all_chains=all_chains),
    }


@app.get("/api/chains/{chain_id}/minigame")
async def api_get_minigame(chain_id: str, db: AsyncSession = Depends(get_db)):
    try:
        return await get_chain_minigame(db, chain_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc


@app.post("/api/chains/{chain_id}/minigame/solve")
async def api_solve_minigame(
    chain_id: str, payload: SolveMinigameRequest, db: AsyncSession = Depends(get_db)
):
    player = await ensure_bootstrap_world(db)
    try:
        res = await solve_chain_minigame(db, chain_id, payload.selected_index)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "correct": res["correct"],
        "message": res["message"],
        "chain": serialize_chain(res["chain"], player, include_links=True, all_chains=all_chains),
    }


@app.post("/api/chains/{chain_id}/links")
async def api_submit_link(
    chain_id: str, payload: SubmitLinkRequest, db: AsyncSession = Depends(get_db)
):
    player = await ensure_bootstrap_world(db)
    try:
        chain = await submit_human_step(
            db,
            chain_id=chain_id,
            content=payload.content,
            new_law=payload.new_law,
            relay_note=payload.relay_note,
            parallel_whisper=payload.parallel_whisper,
            auto_advance_bots=payload.auto_advance_bots,
            move_type=payload.move_type,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return serialize_chain(chain, player, include_links=True, all_chains=all_chains)


@app.post("/api/chains/{chain_id}/links/{step_index}/trust")
async def api_trust_link(chain_id: str, step_index: int, db: AsyncSession = Depends(get_db)):
    player = await ensure_bootstrap_world(db)
    try:
        res = await toggle_trust_link(db, chain_id, step_index)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "trusted": res["trusted"],
        "message": res["message"],
        "chain": serialize_chain(res["chain"], player, include_links=True, all_chains=all_chains),
    }


@app.post("/api/chains/{chain_id}/links/{step_index}/repair")
async def api_repair_link(
    chain_id: str,
    step_index: int,
    payload: RepairLinkRequest,
    db: AsyncSession = Depends(get_db),
):
    player = await ensure_bootstrap_world(db)
    try:
        res = await repair_link_distortion(
            db,
            chain_id=chain_id,
            step_index=step_index,
            claimed_type=payload.claimed_type,
            repair_note=payload.repair_note,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "hit": res["hit"],
        "distortion_type": res["distortion_type"],
        "distortion_clue": res["distortion_clue"],
        "message": res["message"],
        "chain": serialize_chain(res["chain"], player, include_links=True, all_chains=all_chains),
    }


@app.post("/api/chains/{chain_id}/advance")
async def api_advance_step(chain_id: str, db: AsyncSession = Depends(get_db)):
    player = await ensure_bootstrap_world(db)
    try:
        chain = await advance_single_network_step(db, chain_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return serialize_chain(chain, player, include_links=True, all_chains=all_chains)


@app.post("/api/chains/{chain_id}/resonance")
async def api_submit_resonance(
    chain_id: str, payload: ResonanceVoteRequest, db: AsyncSession = Depends(get_db)
):
    player = await ensure_bootstrap_world(db)
    try:
        result = await submit_resonance_vote(
            db,
            chain_id=chain_id,
            suspected_ai_steps=payload.suspected_ai_steps,
            best_human_step=payload.best_human_step,
            reasoning_note=payload.reasoning_note,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "chain": serialize_chain(result["chain"], player, include_links=True, all_chains=all_chains),
        "vote_commit_hash": result["vote_commit_hash"],
        "human_victory": result["human_victory"],
        "detection_accuracy": result["detection_accuracy"],
        "human_resonance_won": result["human_resonance_won"],
        "energy_field": result["energy_field"],
        "verdict_message": result["verdict_message"],
    }


@app.get("/api/chains/{chain_id}/verify")
async def api_verify_chain(chain_id: str, db: AsyncSession = Depends(get_db)):
    try:
        return await verify_chain_integrity(db, chain_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc


@app.post("/api/chains/{chain_id}/links/{step_index}/consensus")
async def api_consensus_attest(
    chain_id: str,
    step_index: int,
    payload: ConsensusAttestRequest,
    db: AsyncSession = Depends(get_db),
):
    player = await ensure_bootstrap_world(db)
    try:
        res = await attest_pending_link(
            db,
            chain_id=chain_id,
            step_index=step_index,
            verdict=payload.verdict,
            note=payload.note,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    all_chains = await _load_all_chains_for_backlinks(db)
    return {
        "status": res["status"],
        "message": res["message"],
        "chain": serialize_chain(res["chain"], player, include_links=True, all_chains=all_chains),
    }


@app.post("/api/arena/complete")
async def api_arena_complete(
    payload: ArenaCompleteRequest,
    db: AsyncSession = Depends(get_db),
):
    return await record_arena_result(
        db,
        won=payload.won,
        tasks_done=payload.tasks_done,
        saboteurs_caught=payload.saboteurs_caught,
        coherence_left=payload.coherence_left,
        chain_id=payload.chain_id,
        evidence_collected=payload.evidence_collected,
    )


@app.get("/api/chains/{chain_id}/tamper-test")
async def api_tamper_test(
    chain_id: str,
    step_index: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await simulate_tamper_test(db, chain_id, tamper_step_index=step_index)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Цепочка не найдена") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# --- Новый сервис «Эхо-Мост» (Слепая Взаимопомощь и Парадокс-Синтезатор) ---


@app.get("/api/echo/capsules")
async def api_list_echo_capsules(db: AsyncSession = Depends(get_db)):
    return await list_echo_state(db)


@app.post("/api/echo/capsules")
async def api_create_echo_capsule(
    payload: CreateEchoCapsuleRequest, db: AsyncSession = Depends(get_db)
):
    capsule = await create_echo_capsule(
        db,
        title=payload.title,
        dilemma_text=payload.dilemma_text,
        desired_real_step=payload.desired_real_step,
        sphere_id=payload.sphere_id,
    )
    return {"capsule": capsule, "message": f"Слепая капсула «{capsule['title']}» запущена в Эхо-Мост!"}


@app.post("/api/echo/capsules/{capsule_id}/respond")
async def api_respond_echo_capsule(
    capsule_id: str,
    payload: AddEchoResponseRequest,
    db: AsyncSession = Depends(get_db),
):
    try:
        return await add_echo_response(
            db,
            capsule_id=capsule_id,
            content=payload.content,
            real_world_action=payload.real_world_action,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/echo/capsules/{capsule_id}/resolve")
async def api_resolve_echo_capsule(
    capsule_id: str,
    payload: ResolveEchoCapsuleRequest,
    db: AsyncSession = Depends(get_db),
):
    try:
        return await resolve_echo_capsule(
            db,
            capsule_id=capsule_id,
            chosen_response_id=payload.chosen_response_id,
            suspected_ai_ids=payload.suspected_ai_ids,
            real_step_commitment=payload.real_step_commitment,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/echo/paradox-bridge")
async def api_forge_paradox_bridge(
    payload: ForgeParadoxBridgeRequest,
    db: AsyncSession = Depends(get_db),
):
    try:
        return await forge_paradox_bridge(
            db,
            chain_a_id=payload.chain_a_id,
            chain_b_id=payload.chain_b_id,
            synthesis_title=payload.synthesis_title,
            synthesis_content=payload.synthesis_content,
            real_step_law=payload.real_step_law,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/echo/capsules/{capsule_id}/future-echo")
async def api_future_echo_capsule(
    capsule_id: str,
    payload: FutureEchoRequest,
    db: AsyncSession = Depends(get_db),
):
    try:
        return await confirm_future_echo(
            db,
            capsule_id=capsule_id,
            reflection=payload.reflection,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


