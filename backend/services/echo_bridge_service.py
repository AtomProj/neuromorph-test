from __future__ import annotations

import hashlib
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.agents.archetypes import (
    SPHERE_BY_ID,
    STORY_FORMATS,
    STORY_FORMAT_TO_SPHERE,
)
from backend.agents.embeddings import compute_text_embedding, cosine_similarity
from backend.crypto.neurochain import compute_content_commit, sign_commit
from backend.db.models import (
    BotTactic,
    EchoCapsule,
    EchoResponse,
    Participant,
    StoryChain,
)
from backend.services.game_service import create_spark_chain, ensure_bootstrap_world


def _extract_primary_law(chain: StoryChain) -> str:
    for link in sorted(chain.links or [], key=lambda l: l.step_index):
        for law in link.logic_laws or []:
            if law and law.strip():
                return law.strip()
    fmt = STORY_FORMATS.get(chain.story_format)
    return fmt.default_law if fmt else "Честный шаг сильнее красивого шаблона."


def _sign_echo_response(participant: Participant, capsule_id: str, content: str) -> str:
    commit = compute_content_commit(content, [], "", participant.ephemeral_hash)
    prev_stub = hashlib.sha256(f"ECHO_CAPSULE|{capsule_id}".encode()).hexdigest()
    return sign_commit(participant.private_key_hex, commit, prev_stub, 0)


async def _find_rag_anchor_chains(
    db: AsyncSession, query_emb: list[float]
) -> list[dict[str, Any]]:
    chains = (
        await db.execute(
            select(StoryChain).options(selectinload(StoryChain.links))
        )
    ).scalars().all()
    if not chains:
        return []

    scored: list[tuple[float, StoryChain]] = []
    for c in chains:
        emb = list(c.summary_embedding) if c.summary_embedding is not None else compute_text_embedding(c.title)
        sim = cosine_similarity(query_emb, emb)
        scored.append((sim, c))
    scored.sort(key=lambda item: -item[0])

    anchors: list[dict[str, Any]] = []
    # 1. Closest resonance anchor
    top_sim, top_chain = scored[0]
    sid = STORY_FORMAT_TO_SPHERE.get(top_chain.story_format, "stories")
    anchors.append(
        {
            "chain_id": top_chain.id,
            "title": top_chain.title,
            "sphere_id": sid,
            "sphere_label": SPHERE_BY_ID[sid].label,
            "law": _extract_primary_law(top_chain),
            "similarity_pct": round(max(0.0, min(1.0, (top_sim + 1.0) / 2.0)) * 100.0, 1),
            "anchor_kind": "resonance",
        }
    )

    # 2. Creative tension / paradox anchor (most contrasting remaining chain)
    if len(scored) > 1:
        paradox_sim, paradox_chain = scored[-1]
        p_sid = STORY_FORMAT_TO_SPHERE.get(paradox_chain.story_format, "stories")
        anchors.append(
            {
                "chain_id": paradox_chain.id,
                "title": paradox_chain.title,
                "sphere_id": p_sid,
                "sphere_label": SPHERE_BY_ID[p_sid].label,
                "law": _extract_primary_law(paradox_chain),
                "similarity_pct": round(max(0.0, min(1.0, (paradox_sim + 1.0) / 2.0)) * 100.0, 1),
                "anchor_kind": "paradox",
            }
        )
    return anchors


def _clip_words(text: str, max_len: int = 84) -> str:
    clean = text.strip().rstrip(".")
    if len(clean) <= max_len:
        return clean
    cut = clean[:max_len].rsplit(" ", 1)[0].rstrip(",;:—–- ")
    return f"{cut}…"


def _make_ai_disguised_specs(
    title: str, dilemma_text: str, anchor_law: str
) -> list[dict[str, Any]]:
    """Генерирует 2 тонких ИИ-отклика-маски: Гладкий Коуч и Псевдо-Философ."""
    topic_hint = _clip_words(title, 54)
    law_quote = _clip_words(anchor_law, 84)
    return [
        {
            "ai_trick_type": "smooth_coach",
            "ai_trick_explanation": (
                "Трюк «Гладкий Коуч»: универсальный чек-лист («разбейте на 5 шагов», «зона комфорта», "
                "«синергия»), который звучит бодро, но подходит к любому запросу и не касается реального страха автора."
            ),
            "content": (
                f"По теме «{topic_hint}» важно выстроить сбалансированную стратегию роста: "
                "разбейте большую цель на 5 измеримых микрошагов, сфокусируйтесь на позитивной "
                "мотивации и позвольте себе смело выйти из зоны комфорта ради устойчивой синергии."
            ),
            "real_world_action": "Составить детальный план из 5 KPI и отслеживать прогресс в таблице.",
        },
        {
            "ai_trick_type": "hollow_philosopher",
            "ai_trick_explanation": (
                "Трюк «Псевдо-Философ»: красивая отстранённая метафора, которая уводит от конкретного "
                "живого действия и подменяет решение туманным «принятием пустоты»."
            ),
            "content": (
                f"Если всмотреться глубже, сама дилемма — лишь зеркало внутреннего горизонта. "
                f"Даже закон «{law_quote}» подсказывает: не нужно ничего менять вовне, "
                "достаточно созерцать напряжение между формой и тишиной, пока ответ не растворится сам."
            ),
            "real_world_action": "Ничего не предпринимать 7 дней и наблюдать за потоком мыслей.",
        },
    ]


def _make_human_peer_reply(title: str, desired_real_step: str, anchor_law: str) -> tuple[str, str]:
    action = desired_real_step.strip() or "Сделать один неидеальный 15-минутный черновик сегодня вечером"
    law_quote = _clip_words(anchor_law, 84)
    content = (
        f"Я сам месяцами откладывал похожую штуку — казалось, что без идеального старта всё зря. "
        f"Сломал ступор глупым правилом: разрешил себе сделать откровенно «кривую» версию ровно за 15 минут "
        f"и показать одному человеку без оправданий. Закон из соседней ветки («{law_quote}») тут бьёт в точку: "
        f"пока ты торгуешься с собой в голове, живой шаг не случается."
    )
    return content, action


async def ensure_seed_echo_capsules(db: AsyncSession) -> None:
    """Создаёт 3 стартовые живые слепые капсулы «Эхо-Моста», если таблица пуста."""
    existing = (await db.execute(select(EchoCapsule.id).limit(1))).first()
    if existing:
        return

    player = await ensure_bootstrap_world(db)
    participants = (await db.execute(select(Participant))).scalars().all()
    human_peer = next(
        (p for p in participants if p.is_human and p.id != player.id), player
    )
    bots = [p for p in participants if not p.is_human]
    bot_a = bots[0] if bots else player
    bot_b = bots[1] if len(bots) > 1 else bot_a

    seeds = [
        {
            "author": human_peer,
            "sphere_id": "aid",
            "title": "Маленький проект без страха перфекционизма",
            "dilemma_text": (
                "Полгода вынашиваю идею небольшого живого проекта для людей, но каждый раз, открывая "
                "чистый лист, начинаю всё переделывать и закрываю вкладку. Кажется, что пока нет "
                "безупречной архитектуры, показывать миру стыдно."
            ),
            "desired_real_step": "Собрать и показать первый живой набросок за один вечер",
            "human_content": (
                "У меня сработал неожиданный приём: я нарочно назвал файл «Черновик, который не жалко сжечь» "
                "и поставил таймер на 25 минут. Как только снял с него обязанность быть шедевром, руки сами "
                "нашли самую честную деталь — она и стала сердцем проекта."
            ),
            "human_action": "Создать файл «Черновик на 25 минут», сделать одну работающую сцену и отправить другу.",
            "order": ("ai_0", "human", "ai_1"),
        },
        {
            "author": human_peer,
            "sphere_id": "music",
            "title": "Ночная мелодия города без штампов",
            "dilemma_text": (
                "Хочу записать короткую инструментальную зарисовку про вечерний город, но любые "
                "аккорды звучат как фоновая музыка из рекламы. Не хватает настоящей интонации."
            ),
            "desired_real_step": "Записать 40-секундный этюд на основе реального уличного ритма",
            "human_content": (
                "Выйди на балкон или на остановку на 3 минуты с диктофоном телефона и поймай один "
                "неровный реальный ритм — шаг прохожего, гул лифта, мигание светофора. Подложи поверх "
                "всего три ноты на фортепиано или голосом. Неидеальный шум города сразу убивает рекламный глянец."
            ),
            "human_action": "Записать 15 секунд живого шума улицы и напеть поверх него одну простую фразу из 4 нот.",
            "order": ("human", "ai_0", "ai_1"),
        },
        {
            "author": human_peer,
            "sphere_id": "stories",
            "title": "Живое дело во дворе без официоза",
            "dilemma_text": (
                "Хочется, чтобы соседи по дому знали друг друга не только по ссорам в чате, "
                "но страшно выглядеть навязчивым организатором, которого все проигнорируют."
            ),
            "desired_real_step": "Запустить тёплое микро-действие в подъезде без собраний",
            "human_content": (
                "Не зови никого «на мероприятие» — оставь внизу маленькую полку или коробку с одной "
                "своей любимой книгой и запиской от руки: «Прочитал, делюсь; можно забрать или положить "
                "свою с одной строчкой внутри». Тихий честный жест без обязательств притягивает своих сам."
            ),
            "human_action": "Положить у почтовых ящиков одну книгу с тёплой запиской от руки и карандашом.",
            "order": ("ai_1", "ai_0", "human"),
        },
    ]

    for seed in seeds:
        emb = compute_text_embedding(f"{seed['title']} {seed['dilemma_text']}")
        anchors = await _find_rag_anchor_chains(db, emb)
        anchor_law = anchors[0]["law"] if anchors else "Живой поступок важнее безупречной теории."

        capsule = EchoCapsule(
            author_id=seed["author"].id,
            author_ephemeral_hash=seed["author"].ephemeral_hash,
            sphere_id=seed["sphere_id"],
            title=seed["title"],
            dilemma_text=seed["dilemma_text"],
            desired_real_step=seed["desired_real_step"],
            status="open",
            rag_anchor_chains=anchors,
            embedding=emb,
            responses=[],
        )
        db.add(capsule)
        await db.flush()

        ai_specs = _make_ai_disguised_specs(seed["title"], seed["dilemma_text"], anchor_law)
        pool = {
            "human": (
                human_peer,
                False,
                "",
                "",
                seed["human_content"],
                seed["human_action"],
            ),
            "ai_0": (
                bot_a,
                True,
                ai_specs[0]["ai_trick_type"],
                ai_specs[0]["ai_trick_explanation"],
                ai_specs[0]["content"],
                ai_specs[0]["real_world_action"],
            ),
            "ai_1": (
                bot_b,
                True,
                ai_specs[1]["ai_trick_type"],
                ai_specs[1]["ai_trick_explanation"],
                ai_specs[1]["content"],
                ai_specs[1]["real_world_action"],
            ),
        }

        for idx, key in enumerate(seed["order"], start=1):
            author_obj, is_ai, trick_type, trick_exp, content, action = pool[key]
            resp = EchoResponse(
                capsule_id=capsule.id,
                author_id=author_obj.id,
                author_ephemeral_hash=author_obj.ephemeral_hash,
                mask_label=f"Эхо-{idx:02d}",
                is_ai_disguised=is_ai,
                ai_trick_type=trick_type,
                ai_trick_explanation=trick_exp,
                content=content,
                real_world_action=action,
                signature_hex=_sign_echo_response(author_obj, capsule.id, content),
            )
            capsule.responses.append(resp)

    await db.commit()


def serialize_echo_capsule(capsule: EchoCapsule, player_id: str) -> dict[str, Any]:
    revealed = capsule.status == "sealed"
    sphere = SPHERE_BY_ID.get(capsule.sphere_id, SPHERE_BY_ID["aid"])
    responses_out: list[dict[str, Any]] = []
    for r in capsule.responses or []:
        item: dict[str, Any] = {
            "id": r.id,
            "mask_label": r.mask_label,
            "author_ephemeral_short": r.author_ephemeral_hash[:10],
            "is_you": r.author_id == player_id,
            "content": r.content,
            "real_world_action": r.real_world_action,
            "signature_short": r.signature_hex[:12],
            "selected_as_best": r.selected_as_best,
            "flagged_as_ai": r.flagged_as_ai,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        if revealed:
            item["is_ai_disguised"] = r.is_ai_disguised
            item["ai_trick_type"] = r.ai_trick_type
            item["ai_trick_label"] = (
                "ИИ: Гладкий Коуч"
                if r.ai_trick_type == "smooth_coach"
                else "ИИ: Псевдо-Философ"
                if r.ai_trick_type == "hollow_philosopher"
                else "Живой Нейрон"
            )
            item["ai_trick_explanation"] = r.ai_trick_explanation
        responses_out.append(item)

    return {
        "id": capsule.id,
        "title": capsule.title,
        "sphere_id": capsule.sphere_id,
        "sphere_label": sphere.label,
        "author_ephemeral_short": capsule.author_ephemeral_hash[:10],
        "is_yours": capsule.author_id == player_id,
        "dilemma_text": capsule.dilemma_text,
        "desired_real_step": capsule.desired_real_step,
        "status": capsule.status,
        "revealed": revealed,
        "rag_anchor_chains": capsule.rag_anchor_chains or [],
        "synthesis_hash": capsule.synthesis_hash,
        "chosen_response_id": capsule.chosen_response_id,
        "human_triumph": capsule.human_triumph,
        "real_step_commitment": capsule.real_step_commitment,
        "future_echo_done": getattr(capsule, "future_echo_done", False),
        "future_echo_reflection": getattr(capsule, "future_echo_reflection", ""),
        "future_echo_hash": getattr(capsule, "future_echo_hash", ""),
        "created_bridge_chain_id": capsule.created_bridge_chain_id,
        "responses": responses_out,
        "created_at": capsule.created_at.isoformat() if capsule.created_at else None,
    }


async def compute_paradox_pairs(db: AsyncSession) -> list[dict[str, Any]]:
    """Находит до 3 диалектических пар цепочек в зоне творческого натяжения pgvector."""
    chains = (
        await db.execute(
            select(StoryChain)
            .options(selectinload(StoryChain.links))
            .order_by(StoryChain.created_at.asc())
        )
    ).scalars().all()
    if len(chains) < 2:
        return []

    embs = [
        list(c.summary_embedding) if c.summary_embedding is not None else compute_text_embedding(c.title)
        for c in chains
    ]

    candidates: list[tuple[float, StoryChain, StoryChain, float]] = []
    for i in range(len(chains)):
        for j in range(i + 1, len(chains)):
            ca, cb = chains[i], chains[j]
            # Skip already directly linked parent-child pairs
            if cb.parent_chain_id == ca.id or ca.parent_chain_id == cb.id:
                continue
            sim = cosine_similarity(embs[i], embs[j])
            norm_sim = max(0.0, min(1.0, (sim + 1.0) / 2.0))
            # Creative tension peaks when chains are neither clones nor completely alien (~0.45)
            tension = 1.0 - abs(norm_sim - 0.45)
            if ca.story_format != cb.story_format:
                tension += 0.18
            candidates.append((tension, ca, cb, norm_sim))

    if not candidates:
        ca, cb = chains[0], chains[1]
        candidates.append((0.75, ca, cb, 0.5))

    candidates.sort(key=lambda item: -item[0])

    pairs: list[dict[str, Any]] = []
    used_pairs: set[tuple[str, str]] = set()
    for tension, ca, cb, norm_sim in candidates:
        key = (ca.id, cb.id)
        if key in used_pairs:
            continue
        used_pairs.add(key)
        law_a = _extract_primary_law(ca)
        law_b = _extract_primary_law(cb)
        sa = STORY_FORMAT_TO_SPHERE.get(ca.story_format, "stories")
        sb = STORY_FORMAT_TO_SPHERE.get(cb.story_format, "stories")
        tension_pct = max(48, min(97, round(tension * 78)))
        short_a = ca.title.split(",")[0][:28].strip()
        short_b = cb.title.split(",")[0][:28].strip()
        pairs.append(
            {
                "pair_id": f"{ca.id[:8]}_{cb.id[:8]}",
                "tension_pct": tension_pct,
                "similarity_pct": round(norm_sim * 100.0, 1),
                "chain_a": {
                    "id": ca.id,
                    "title": ca.title,
                    "sphere_label": SPHERE_BY_ID[sa].label,
                    "law": law_a,
                },
                "chain_b": {
                    "id": cb.id,
                    "title": cb.title,
                    "sphere_label": SPHERE_BY_ID[sb].label,
                    "law": law_b,
                },
                "prompt_question": (
                    f"Какая живая идея, история или поступок способна примирить закон "
                    f"«{law_a[:60]}» с законом «{law_b[:60]}»?"
                ),
                "starter_title": f"Мост: {short_a} × {short_b}",
                "starter_law": "Синтез живёт там, где противоречие двух правил рождает честный человеческий выбор.",
                "starter_draft": (
                    f"На стыке двух ветвей — «{short_a}» и «{short_b}» — возникает парадокс: "
                    f"если удержать оба закона одновременно, становится ясно, что подлинная свобода "
                    f"начинается не с отмены границ, а с искреннего поступка прямо сейчас."
                ),
            }
        )
        if len(pairs) >= 3:
            break
    return pairs


async def list_echo_state(db: AsyncSession) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    await ensure_seed_echo_capsules(db)
    capsules = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .order_by(EchoCapsule.created_at.desc())
        )
    ).scalars().all()
    paradox_pairs = await compute_paradox_pairs(db)
    serialized = [serialize_echo_capsule(c, player.id) for c in capsules]
    return {
        "capsules": serialized,
        "paradox_pairs": paradox_pairs,
        "stats": {
            "total_capsules": len(serialized),
            "open_capsules": sum(1 for c in serialized if c["status"] == "open"),
            "sealed_capsules": sum(1 for c in serialized if c["status"] == "sealed"),
            "human_triumphs": sum(1 for c in serialized if c["human_triumph"] is True),
            "future_echo_count": sum(1 for c in serialized if c["future_echo_done"] is True),
        },
    }


async def create_echo_capsule(
    db: AsyncSession,
    *,
    title: str,
    dilemma_text: str,
    desired_real_step: str = "",
    sphere_id: str = "aid",
) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    await ensure_seed_echo_capsules(db)
    participants = (await db.execute(select(Participant))).scalars().all()
    human_peer = next(
        (p for p in participants if p.is_human and p.id != player.id), player
    )
    bots = [p for p in participants if not p.is_human]
    bot_a = bots[0] if bots else player
    bot_b = bots[1] if len(bots) > 1 else bot_a

    safe_sphere = sphere_id if sphere_id in SPHERE_BY_ID else "aid"
    emb = compute_text_embedding(f"{title} {dilemma_text}")
    anchors = await _find_rag_anchor_chains(db, emb)
    anchor_law = anchors[0]["law"] if anchors else "Честный шаг сильнее красивого шаблона."

    capsule = EchoCapsule(
        author_id=player.id,
        author_ephemeral_hash=player.ephemeral_hash,
        sphere_id=safe_sphere,
        title=title.strip(),
        dilemma_text=dilemma_text.strip(),
        desired_real_step=desired_real_step.strip(),
        status="open",
        rag_anchor_chains=anchors,
        embedding=emb,
        responses=[],
    )
    db.add(capsule)
    await db.flush()

    ai_specs = _make_ai_disguised_specs(title, dilemma_text, anchor_law)
    h_content, h_action = _make_human_peer_reply(title, desired_real_step, anchor_law)

    # Deterministic shuffle based on title hash so human reply isn't always in the same slot
    slot = int(hashlib.sha256(title.encode()).hexdigest()[:2], 16) % 3
    entries = [
        (
            bot_a,
            True,
            ai_specs[0]["ai_trick_type"],
            ai_specs[0]["ai_trick_explanation"],
            ai_specs[0]["content"],
            ai_specs[0]["real_world_action"],
        ),
        (
            bot_b,
            True,
            ai_specs[1]["ai_trick_type"],
            ai_specs[1]["ai_trick_explanation"],
            ai_specs[1]["content"],
            ai_specs[1]["real_world_action"],
        ),
    ]
    entries.insert(slot, (human_peer, False, "", "", h_content, h_action))

    for idx, (author_obj, is_ai, trick_type, trick_exp, content, action) in enumerate(
        entries, start=1
    ):
        capsule.responses.append(
            EchoResponse(
                capsule_id=capsule.id,
                author_id=author_obj.id,
                author_ephemeral_hash=author_obj.ephemeral_hash,
                mask_label=f"Эхо-{idx:02d}",
                is_ai_disguised=is_ai,
                ai_trick_type=trick_type,
                ai_trick_explanation=trick_exp,
                content=content,
                real_world_action=action,
                signature_hex=_sign_echo_response(author_obj, capsule.id, content),
            )
        )

    player.impulse_balance = round((player.impulse_balance or 0.0) + 1.0, 2)
    player.rep_visionary = round((player.rep_visionary or 1.0) + 0.2, 2)
    await db.commit()

    refreshed = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule.id)
        )
    ).scalar_one()
    return serialize_echo_capsule(refreshed, player.id)


async def add_echo_response(
    db: AsyncSession,
    *,
    capsule_id: str,
    content: str,
    real_world_action: str = "",
) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    capsule = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule_id)
        )
    ).scalar_one_or_none()
    if not capsule:
        raise KeyError("Капсула не найдена")
    if capsule.status != "open":
        raise ValueError("Эта капсула уже запечатана.")

    next_num = len(capsule.responses or []) + 1
    resp = EchoResponse(
        capsule_id=capsule.id,
        author_id=player.id,
        author_ephemeral_hash=player.ephemeral_hash,
        mask_label=f"Эхо-{next_num:02d}",
        is_ai_disguised=False,
        ai_trick_type="",
        ai_trick_explanation="",
        content=content.strip(),
        real_world_action=real_world_action.strip(),
        signature_hex=_sign_echo_response(player, capsule.id, content.strip()),
    )
    capsule.responses.append(resp)
    player.impulse_balance = round((player.impulse_balance or 0.0) + 1.5, 2)
    player.rep_catalyst = round((player.rep_catalyst or 1.0) + 0.3, 2)
    await db.commit()

    refreshed = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule.id)
        )
    ).scalar_one()
    return {
        "capsule": serialize_echo_capsule(refreshed, player.id),
        "message": "Ваш слепой отклик подписан Ed25519 и вложен в капсулу! (+1.5 ⚡, +0.3 Катализатор)",
    }


async def resolve_echo_capsule(
    db: AsyncSession,
    *,
    capsule_id: str,
    chosen_response_id: str,
    suspected_ai_ids: list[str] | None = None,
    real_step_commitment: str = "",
) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    capsule = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule_id)
        )
    ).scalar_one_or_none()
    if not capsule:
        raise KeyError("Капсула не найдена")
    if capsule.status == "sealed":
        raise ValueError("Капсула уже вскрыта и запечатана.")

    responses = list(capsule.responses or [])
    chosen = next((r for r in responses if r.id == chosen_response_id), None)
    if not chosen:
        raise ValueError("Указанный отклик не найден в этой капсуле.")

    suspected_set = set(suspected_ai_ids or [])
    ai_hits = 0
    total_ai = 0
    for r in responses:
        r.selected_as_best = r.id == chosen.id
        r.flagged_as_ai = r.id in suspected_set
        if r.is_ai_disguised:
            total_ai += 1
            if r.flagged_as_ai:
                ai_hits += 1

    human_triumph = not chosen.is_ai_disguised
    commitment = real_step_commitment.strip() or chosen.real_world_action or capsule.desired_real_step
    synth_payload = f"ECHO_SYNTH_V1|{capsule.id}|{chosen.id}|{commitment}"
    synthesis_hash = hashlib.sha256(synth_payload.encode("utf-8")).hexdigest()

    capsule.status = "sealed"
    capsule.chosen_response_id = chosen.id
    capsule.human_triumph = human_triumph
    capsule.real_step_commitment = commitment
    capsule.synthesis_hash = synthesis_hash

    if human_triumph:
        imp_gain = round(4.0 + ai_hits * 0.75, 2)
        res_gain = round(18.0 + ai_hits * 4.0, 1)
        player.impulse_balance = round((player.impulse_balance or 0.0) + imp_gain, 2)
        player.resonance_score = round((player.resonance_score or 0.0) + res_gain, 2)
        player.rep_catalyst = round((player.rep_catalyst or 1.0) + 0.6, 2)
        player.rep_guardian = round((player.rep_guardian or 1.0) + 0.5, 2)
        player.rep_visionary = round((player.rep_visionary or 1.0) + 0.3, 2)
        msg = (
            f"Живой отклик победил! Вы выбрали человека и распознали ИИ: {ai_hits}/{total_ai}. "
            f"+{imp_gain:.1f} ⚡, +{res_gain:.0f} ✦ · Создан Артефакт Синтеза!"
        )
    else:
        player.impulse_balance = round((player.impulse_balance or 0.0) + 1.0, 2)
        player.resonance_score = round((player.resonance_score or 0.0) + 5.0, 2)
        player.rep_guardian = round((player.rep_guardian or 1.0) + 0.2, 2)
        trick_key = f"echo_ai_illusion_{chosen.ai_trick_type or 'generic'}"
        existing_tactic = (
            await db.execute(select(BotTactic).where(BotTactic.pattern_name == trick_key))
        ).scalar_one_or_none()
        if existing_tactic:
            existing_tactic.times_observed = (existing_tactic.times_observed or 0) + 1
        else:
            db.add(
                BotTactic(
                    pattern_name=trick_key,
                    observation=chosen.ai_trick_explanation
                    or "ИИ замаскировался под советчика в Эхо-Мосте с помощью гладких общих фраз.",
                    counter_strategy="Ищите личный риск, неидеальную деталь и конкретный шаг в реальности.",
                    times_observed=1,
                    embedding=compute_text_embedding(
                        f"{chosen.ai_trick_type} {chosen.content[:120]}"
                    ),
                )
            )
        msg = (
            f"Маски сняты: выбранный отклик оказался трюком ИИ ({chosen.ai_trick_type}). "
            f"Разбор добавлен в память Мета-Наблюдателя (+1.0 ⚡ за опыт)."
        )

    await db.commit()

    refreshed = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule.id)
        )
    ).scalar_one()

    return {
        "capsule": serialize_echo_capsule(refreshed, player.id),
        "human_triumph": human_triumph,
        "ai_hits": ai_hits,
        "total_ai": total_ai,
        "synthesis_hash": synthesis_hash,
        "message": msg,
    }


async def forge_paradox_bridge(
    db: AsyncSession,
    *,
    chain_a_id: str,
    chain_b_id: str,
    synthesis_title: str,
    synthesis_content: str,
    real_step_law: str,
) -> dict[str, Any]:
    """Сплавляет законы двух цепочек в новый реальный узел-мост StoryChain на Obsidian-графе."""
    player = await ensure_bootstrap_world(db)
    chain_a = (
        await db.execute(
            select(StoryChain)
            .options(selectinload(StoryChain.links))
            .where(StoryChain.id == chain_a_id)
        )
    ).scalar_one_or_none()
    chain_b = (
        await db.execute(
            select(StoryChain)
            .options(selectinload(StoryChain.links))
            .where(StoryChain.id == chain_b_id)
        )
    ).scalar_one_or_none()
    if not chain_a or not chain_b:
        raise KeyError("Одна из родительских цепочек не найдена")

    law_clean = real_step_law.strip() or (
        "Синтез двух законов проверяется одним честным действием в реальности."
    )
    bridge = await create_spark_chain(
        db,
        title=synthesis_title.strip(),
        story_format="reasoning",
        range_spec=f"Диалектический мост: {chain_a.title[:34]} × {chain_b.title[:34]}",
        content=synthesis_content.strip(),
        logic_laws=[law_clean],
        relay_note=f"Синтезировано в Эхо-Мосте из «{chain_a.title}» и «{chain_b.title}».",
        target_length=4,
        auto_advance_bots=True,
    )

    bridge.parent_chain_id = chain_a.id
    bridge.connected_chain_id = chain_b.id
    bridge.branch_depth = max(chain_a.branch_depth or 0, chain_b.branch_depth or 0) + 1
    existing_refs = list(bridge.rag_context_refs or [])
    existing_ids = {r.get("chain_id") for r in existing_refs}
    for parent_ch in (chain_a, chain_b):
        if parent_ch.id not in existing_ids:
            existing_refs.append(
                {
                    "chain_id": parent_ch.id,
                    "title": parent_ch.title,
                    "similarity_pct": 84.0,
                    "snippet": _extract_primary_law(parent_ch)[:120],
                }
            )
    bridge.rag_context_refs = existing_refs

    player.impulse_balance = round((player.impulse_balance or 0.0) + 3.0, 2)
    player.resonance_score = round((player.resonance_score or 0.0) + 14.0, 2)
    player.rep_architect = round((player.rep_architect or 1.0) + 0.5, 2)
    player.rep_visionary = round((player.rep_visionary or 1.0) + 0.5, 2)
    await db.commit()

    return {
        "bridge_chain_id": bridge.id,
        "title": bridge.title,
        "message": f"Создан узел-мост «{bridge.title}» на Obsidian-графе! (+3.0 ⚡, +14 ✦)",
    }


async def confirm_future_echo(
    db: AsyncSession,
    *,
    capsule_id: str,
    reflection: str,
) -> dict[str, Any]:
    """Фаза 2 Эхо-Моста («Эхо из Будущего»): подтверждает реальный шаг и отправляет слепую благодарность помощнику."""
    player = await ensure_bootstrap_world(db)
    capsule = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule_id)
        )
    ).scalar_one_or_none()
    if not capsule:
        raise KeyError("Капсула не найдена")
    if capsule.status != "sealed":
        raise ValueError("Сначала вскройте и запечатайте капсулу, прежде чем отправлять Эхо из Будущего.")
    if capsule.future_echo_done:
        raise ValueError("Эхо из Будущего для этой капсулы уже зафиксировано.")

    clean_reflection = reflection.strip()
    if len(clean_reflection) < 8:
        raise ValueError("Опишите коротко (от 8 символов), что именно удалось сделать в реальности.")

    future_hash = hashlib.sha256(
        f"FUTURE_ECHO_V1|{capsule.id}|{capsule.synthesis_hash}|{clean_reflection}".encode("utf-8")
    ).hexdigest()

    capsule.future_echo_done = True
    capsule.future_echo_reflection = clean_reflection
    capsule.future_echo_hash = future_hash

    player.presence_moments_count = (player.presence_moments_count or 0) + 1
    player.impulse_balance = round((player.impulse_balance or 0.0) + 3.5, 2)
    player.resonance_score = round((player.resonance_score or 0.0) + 16.0, 2)
    player.rep_catalyst = round((player.rep_catalyst or 1.0) + 0.5, 2)
    player.rep_visionary = round((player.rep_visionary or 1.0) + 0.4, 2)
    await db.commit()

    refreshed = (
        await db.execute(
            select(EchoCapsule)
            .options(selectinload(EchoCapsule.responses))
            .where(EchoCapsule.id == capsule.id)
        )
    ).scalar_one()

    return {
        "capsule": serialize_echo_capsule(refreshed, player.id),
        "future_echo_hash": future_hash,
        "message": (
            "Эхо из Будущего отправлено невидимому помощнику! Реальный шаг запечатан "
            "(+3.5 ⚡, +16 ✦, +1 Вкус Настоящего)."
        ),
    }

