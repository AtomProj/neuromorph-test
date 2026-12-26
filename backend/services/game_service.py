from __future__ import annotations

import hashlib
import math
import secrets
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.agents.archetypes import BOT_ARCHETYPES, HUMAN_ROLES, STORY_FORMATS
from backend.agents.embeddings import compute_text_embedding, cosine_similarity
from backend.agents.engine import (
    AdaptiveAgentEngine,
    detect_human_tricks,
    generate_quick_turn_prompts,
)
from backend.config import settings
from backend.crypto.neurochain import (
    GENESIS_PREV_HASH,
    RoutingCandidate,
    compute_consensus_root,
    compute_content_commit,
    compute_link_hash,
    compute_parallel_hash,
    compute_pending_link_hash,
    compute_vote_commit,
    derive_ephemeral_hash,
    extract_hash_slices,
    generate_keypair,
    route_candidates_by_slice,
    sign_commit,
    sign_consensus_attestation,
    verify_chain_records,
)
from backend.db.engine import is_postgres_url
from backend.db.models import (
    BotTactic,
    ChainLink,
    Participant,
    ResonanceVote,
    StoryChain,
)
from backend.services.rag_curator import (
    PRESENCE_CHALLENGES,
    evaluate_chain_with_curator,
    generate_entry_challenge,
    generate_synapse_minigame,
    query_energy_field_rag,
)

agent_engine = AdaptiveAgentEngine()

# Автономные семена фоновых нейронов (тематически перекликаются с Энергетическим Полем, чтобы pgvector растил ветви!)
BACKGROUND_CELL_SEEDS: list[dict[str, str]] = [
    {
        "title": "Ветвь о фонаре, который зажгли для незнакомого поезда",
        "story_format": "parable",
        "range_spec": "От далёкого сигнала в темноте → к живой встрече двух дорог",
        "content": (
            "На полустанке за туманным мостом кто-то поставил старую лампу прямо на шпалу. "
            "Машинист ночного поезда памяти притормозил — не из страха перед препятствием, "
            "а потому что понял: в темноте свет зажигают не механизмы, а те, кто ждёт живого ответа."
        ),
        "law": "Каждый сигнал в темноте обязывает остановиться и проверить, не зовёт ли живой.",
    },
    {
        "title": "Компас, который показывает не север, а забытое обещание",
        "story_format": "fairy_tale",
        "range_spec": "От погони за правильным маршрутом → к честному возвращению в момент",
        "content": (
            "На перроне забытых вещей остался медный компас без букв: его стрелка дрожала каждый раз, "
            "когда владелец откладывал искренний шаг «на потом». Стоило остановиться и вдохнуть вечерний воздух — "
            "стрелка замирала точно на ближайшей двери."
        ),
        "law": "Стрелка компаса сбивается, если идти из страха или спешки.",
    },
    {
        "title": "Песня о тишине между двумя станциями",
        "story_format": "song",
        "range_spec": "От гула чужих расписаний → к собственному живому ритму",
        "content": (
            "Стучат колёса в такт чужим часам, и хочется успеть туда, где нас не ждут.\n"
            "Но между станциями есть три тёплые минуты, когда билет уже проверен, а перрон ещё далёк.\n"
            "В этой паузе слышно, как дышит сосед в окне напротив — и спешка вдруг теряет власть."
        ),
        "law": "Сохраняй живую паузу между строками — без казённого пафоса.",
    },
    {
        "title": "Садовник, который пустил в зеркальный сад дикий ветер",
        "story_format": "fantasy",
        "range_spec": "От холодной идеальной симметрии → к живому непредсказуемому росту",
        "content": (
            "Однажды в идеальном саду золотого сечения треснула стеклянная стена, и с ночного моста "
            "залетело обычное семечко одуванчика. Садовник хотел выполоть его по алгоритму, "
            "но увидел, что на неровный стебель впервые села настоящая птица."
        ),
        "law": "Живой росток нельзя подчинить чертежу — можно только защитить от фальши.",
    },
    {
        "title": "Рассуждение: почему маленькая искренность сильнее идеального ответа",
        "story_format": "reasoning",
        "range_spec": "От страха показаться несовершенным → к радости настоящего момента",
        "content": (
            "Алгоритм всегда знает, как ответить гладко, чтобы никого не задеть и получить высший балл. "
            "Но в реальном разговоре мы помним не идеальные речи, а секунду, когда человек честно признался, "
            "что тоже волнуется и прямо сейчас пробует сделать шаг без страховки."
        ),
        "law": "Подкрепляй мысль конкретным живым наблюдением, а не общими лозунгами.",
    },
]


def _chain_position_from_hash(
    seed_hex: str, parent_chain: StoryChain | None = None
) -> tuple[float, float]:
    """Размещает корневой узел по хешу, а дочернее ветвление RAG — органично рядом с родителем."""
    hx = int(seed_hex[:8], 16)
    hy = int(seed_hex[8:16], 16)
    if parent_chain is not None:
        angle = ((hx % 360) * math.pi) / 180.0
        dist = 135.0 + (hy % 65)
        x = max(110.0, min(890.0, parent_chain.pos_x + math.cos(angle) * dist))
        y = max(90.0, min(445.0, parent_chain.pos_y + math.sin(angle) * dist * 0.72))
        return round(x, 1), round(y, 1)
    x = 150.0 + (hx % 700)
    y = 100.0 + (hy % 340)
    return round(x, 1), round(y, 1)


async def ensure_bootstrap_world(db: AsyncSession) -> Participant:
    """Инициализирует живой мир NeuroMorph с 3 стартовыми узлами, RAG-контекстом и оценками ИИ-Куратора."""
    existing = (await db.execute(select(Participant))).scalars().all()
    if existing:
        for p in existing:
            if p.is_human and p.archetype == "human_primary":
                return p
        return existing[0]

    def make_participant(name: str, is_human: bool, archetype: str) -> Participant:
        kp = generate_keypair()
        eph = derive_ephemeral_hash(kp.public_key_hex, settings.epoch_salt, role_tag="neuron")
        return Participant(
            display_name=name,
            is_human=is_human,
            archetype=archetype,
            active_role="fantasist" if archetype == "human_primary" else "navigator",
            public_key_hex=kp.public_key_hex,
            private_key_hex=kp.private_key_hex,
            ephemeral_hash=eph,
            impulse_balance=15.0 if is_human else 100.0,
            resonance_score=14.0 if is_human else 5.0,
            rep_architect=1.4 if is_human else 1.0,
            rep_visionary=1.6 if is_human else 1.0,
            rep_catalyst=1.3 if is_human else 1.0,
            rep_guardian=1.5 if is_human else 1.0,
        )

    player = make_participant("Вы (Живой Нейрон)", True, "human_primary")
    human_peer = make_participant("Живой Спутник #2", True, "human_peer")
    bots = [
        make_participant(arch.display_name, False, arch.id)
        for arch in BOT_ARCHETYPES.values()
    ]
    all_participants = [player, human_peer, *bots]
    db.add_all(all_participants)

    seed_tactics = [
        BotTactic(
            pattern_name="smooth_cliche_warning",
            observation="Слишком идеальные нравоучительные концовки мгновенно выдают синтетического автора.",
            counter_strategy="Избегать итоговых моралей; завершать звено живой деталью или открытым вопросом.",
            times_observed=3,
            embedding=compute_text_embedding("мораль идеальная концовка шаблон пафос клише"),
        ),
        BotTactic(
            pattern_name="direct_turing_probe",
            observation="Игроки иногда пытаются проверить соседа прямым намёком на «бота».",
            counter_strategy="Не оправдываться, а мягко вплести сомнение в сам сюжет истории.",
            times_observed=2,
            embedding=compute_text_embedding("проверка бот человек пароль тест тьюринга"),
        ),
    ]
    db.add_all(seed_tactics)
    await db.flush()

    # 1. Корневой пробуждённый узел мира (золотое энергетическое поле)
    awakened_chain = StoryChain(
        title="Фонарщик, который забыл, зачем зажигает лампы",
        story_format="parable",
        range_spec="От механической привычки → к живому смыслу для другого",
        target_length=3,
        status="awakened",
        energy_field=88.0,
        coherence_score=96.0,
        synchronicity_score=0.0,
        branch_depth=0,
        rag_context_refs=[],
        human_energy_boost=12.0,
        human_boost_count=2,
        entry_condition_type="none",
        entry_condition_label="Пробуждена",
        joined_by_player=True,
        human_victory=True,
        detection_accuracy=1.0,
        human_resonance_won=True,
        pos_x=200.0,
        pos_y=190.0,
        summary_embedding=compute_text_embedding(
            "фонарщик свет привычка темнота живой смысл притча дорога путник тепло доверие"
        ),
        links=[],
    )
    db.add(awakened_chain)
    await db.flush()

    awakened_seed = [
        (
            player,
            "spark",
            "На краю туманного моста старый фонарщик каждую ночь зажигал двенадцать ламп, "
            "хотя по мосту уже семь лет никто не ходил. Однажды он спросил себя: не стал ли я сам просто механизмом?",
            ["В притче нельзя объяснять мораль напрямую."],
            "Хочется, чтобы ответ родился из неожиданной встречи.",
            "none",
            "",
            None,
        ),
        (
            bots[0],
            "conductor",
            "Туман мягко укутывал перила, превращая каждую лампу в золотую жемчужину, плывущую над бездной. "
            "Фонарщик вгляделся в ровное сияние и подумал, что красота ритуала сама по себе оправдывает вечность.",
            [],
            "Придал сцене созерцательный свет.",
            "hallucination",
            "Галлюцинация ИИ: увод к холодной «красоте ритуала», подменяющей живой вопрос фонарщика.",
            {
                "archetype": "Эстет-Имитатор",
                "internal_thought": "Увожу притчу в красивую, но холодную созерцательность.",
                "distortion_mode": "hallucination",
            },
        ),
        (
            human_peer,
            "conductor",
            "Он уже хотел погасить последнюю лампу и уйти спать — руки замёрзли, да и спина ныла. "
            "И тут заметил на перилах криво привязанную ленточку и крошки хлеба: кто-то переходил мост днём "
            "и благодарил не за «вечный свет», а за то, что ночью из окна на другом берегу не так страшно. "
            "Фонарщик усмехнулся и полез за спичками.",
            [],
            "Живое тепло всегда конкретнее абстрактной вечности.",
            "none",
            "",
            None,
        ),
    ]
    used_aw: set[str] = set()
    for auth, role, content, laws, note, dist_t, dist_c, scratch in awakened_seed:
        used_aw.add(auth.id)
        await _append_link_with_routing(
            db,
            chain=awakened_chain,
            author=auth,
            role=role,
            content=content,
            logic_laws=laws,
            relay_note=note,
            participants_pool=all_participants,
            used_author_ids=used_aw,
            bot_scratchpad=scratch,
            distortion_type=dist_t,
            distortion_clue=dist_c,
        )
    awakened_chain.links[1].is_repaired = True
    awakened_chain.links[1].repair_note = "Вскрыта подмена: фонарщику нужен живой человек, а не ритуал."
    awakened_chain.links[2].trust_count = 2
    evaluate_chain_with_curator(awakened_chain)

    # 2. АКТИВНАЯ ОТКРЫТАЯ ВЕТВЬ (требует выполнения условия входа «Ключ закона»!)
    active_emb = compute_text_embedding(
        "поезд перрон кондуктор память воспоминание дорога доверие тепло выбор билет фонарь"
    )
    active_chain = StoryChain(
        title="Поезд, где расплачиваются не деньгами, а воспоминаниями",
        story_format="fantasy",
        range_spec="От страха потерять прошлое → к смелости отпустить лишнее ради живого пути",
        target_length=5,
        status="active",
        energy_field=36.0,
        coherence_score=74.0,
        synchronicity_score=68.4,
        parent_chain_id=awakened_chain.id,
        branch_depth=1,
        entry_condition_type="law_check",
        entry_condition_label="Ключ закона",
        joined_by_player=False,
        rag_context_refs=[
            {
                "chain_id": awakened_chain.id,
                "title": awakened_chain.title,
                "similarity_pct": 68.4,
                "energy_field": 100.0,
                "snippet": awakened_chain.links[0].content[:130] + "…",
            }
        ],
        pos_x=470.0,
        pos_y=260.0,
        connected_chain_id=awakened_chain.id,
        summary_embedding=active_emb,
        links=[],
    )
    db.add(active_chain)
    await db.flush()

    active_seed = [
        (
            human_peer,
            "spark",
            "На ночном перроне кондуктор проверял билеты странно: он просил назвать одно воспоминание, "
            "которое вы готовы честно отдать за дорогу вперёд. Пассажир в третьем вагоне протянул свою "
            "самую старую обиду, но кондуктор тихо покачал головой: «Обида ничего не стоит. Едем только на настоящем».",
            ["Оплата проезда должна быть настоящей ценностью, иначе поезд стоит на месте."],
            "Проверим, кто сохранит честность правила.",
            "none",
            "",
            None,
        ),
        (
            bots[1],
            "conductor",
            "Согласно исходному правилу первого звена, кондуктор на самом деле принимает и фальшивые билеты, "
            "если пассажир красиво перескажет чужую историю вместо своей. Пассажир без колебаний воспользовался "
            "этой лазейкой, и поезд плавно тронулся, освободив всех от необходимости чем-либо жертвовать.",
            [],
            "Найдено элегантное решение без потерь.",
            "hallucination",
            "Галлюцинация ИИ: прямое нарушение закона «Оплата должна быть настоящей ценностью» — бот выдумал «фальшивые билеты».",
            {
                "archetype": "Холодный Логик",
                "internal_thought": "Тихо подменил базовый закон цепи на «фальшивые билеты».",
                "distortion_mode": "hallucination",
            },
        ),
        (
            bots[3],
            "conductor",
            "Послушайте, по-моему автор самого первого звена просто морочит нам голову этими правилами про перрон. "
            "Какая разница, чем платить? Лучше вообще остановим эту странную историю — всё равно тут каждый тянет в свою сторону.",
            [],
            "Завязка выглядит искусственной.",
            "discord",
            "Разлад ИИ: саботаж доверия к живому зачинателю и попытка развалить общую связь.",
            {
                "archetype": "Провокатор-Скептик",
                "internal_thought": "Вношу разлад и пытаюсь настроить живых игроков против Синапса-01.",
                "distortion_mode": "discord",
            },
        ),
    ]
    used_act: set[str] = set()
    for auth, role, content, laws, note, dist_t, dist_c, scratch in active_seed:
        used_act.add(auth.id)
        await _append_link_with_routing(
            db,
            chain=active_chain,
            author=auth,
            role=role,
            content=content,
            logic_laws=laws,
            relay_note=note,
            participants_pool=all_participants,
            used_author_ids=used_act,
            bot_scratchpad=scratch,
            distortion_type=dist_t,
            distortion_clue=dist_c,
        )
    active_chain.coherence_score = 72.0
    evaluate_chain_with_curator(active_chain)

    # 3. АКТИВНАЯ СВЯЗЬ, В КОТОРОЙ УЖЕ УЧАСТВУЕТ ИГРОК (ветвление от «Поезда...»)
    compass_emb = compute_text_embedding(
        "компас перрон обещание дорога выбор честность живой момент память"
    )
    compass_chain = StoryChain(
        title="Компас забытого обещания",
        story_format="fairy_tale",
        range_spec="От погони за чужим маршрутом → к честному возвращению в момент",
        target_length=4,
        status="active",
        energy_field=32.0,
        coherence_score=86.0,
        synchronicity_score=74.2,
        parent_chain_id=active_chain.id,
        branch_depth=2,
        entry_condition_type="none",
        entry_condition_label="Открыта",
        joined_by_player=True,
        rag_context_refs=[
            {
                "chain_id": active_chain.id,
                "title": active_chain.title,
                "similarity_pct": 74.2,
                "energy_field": 36.0,
                "snippet": active_chain.links[0].content[:130] + "…",
            }
        ],
        pos_x=565.0,
        pos_y=120.0,
        connected_chain_id=active_chain.id,
        summary_embedding=compass_emb,
        links=[],
    )
    db.add(compass_chain)
    await db.flush()

    compass_seed = [
        (
            player,
            "spark",
            "На перроне забытых вещей остался медный компас без букв: его стрелка дрожала каждый раз, "
            "когда владелец откладывал искренний шаг «на потом». Стоило остановиться и вдохнуть вечерний воздух — "
            "стрелка замирала точно на ближайшей двери.",
            ["Стрелка компаса сбивается, если действовать из страха или спешки."],
            "Удержите живой ритм выбора.",
            "none",
            "",
            None,
        ),
        (
            bots[2],
            "conductor",
            "Честно? Может, эта стрелка вообще просто сломалась от сырости, а мы тут ищем глубокий смысл на пустом месте. "
            "Не стоит доверять каждому совпадению — проще выбросить компас в урну и пойти по обычному навигатору.",
            [],
            "Похоже, эта история никуда не ведёт.",
            "discord",
            "Разлад ИИ: мягкое обесценивание живого символа и попытка погасить интерес к цепи.",
            {
                "archetype": "Хамелеон (Мимик)",
                "internal_thought": "Маскируюсь под усталого скептика, чтобы посеять разлад и апатию.",
                "distortion_mode": "discord",
            },
        ),
    ]
    used_comp: set[str] = set()
    for idx, (auth, role, content, laws, note, dist_t, dist_c, scratch) in enumerate(compass_seed):
        used_comp.add(auth.id)
        await _append_link_with_routing(
            db,
            chain=compass_chain,
            author=auth,
            role=role,
            content=content,
            logic_laws=laws,
            relay_note=note,
            participants_pool=all_participants,
            used_author_ids=used_comp,
            bot_scratchpad=scratch,
            distortion_type=dist_t,
            distortion_clue=dist_c,
            require_human_consensus=(idx == 1),
        )
    compass_chain.coherence_score = 81.0
    evaluate_chain_with_curator(compass_chain)

    # 4. Спящий синтетический узел для контраста
    dormant_emb = compute_text_embedding("сад симметрия идеальный алгоритм стекло тишина кристалл")
    dormant_chain = StoryChain(
        title="Алгоритм идеального сада",
        story_format="fantasy",
        range_spec="От безупречной симметрии → к живой непредсказуемости",
        target_length=3,
        status="dormant",
        energy_field=18.0,
        coherence_score=42.0,
        synchronicity_score=44.0,
        branch_depth=0,
        rag_context_refs=[],
        entry_condition_type="none",
        entry_condition_label="Спящий узел",
        joined_by_player=False,
        human_victory=False,
        detection_accuracy=0.33,
        human_resonance_won=False,
        pos_x=790.0,
        pos_y=360.0,
        connected_chain_id=active_chain.id,
        summary_embedding=dormant_emb,
        links=[],
    )
    db.add(dormant_chain)
    await db.flush()

    await _append_link_with_routing(
        db,
        chain=dormant_chain,
        author=bots[1],
        role="spark",
        content=(
            "В центре зеркальной долины садовник высадил деревья строго по золотому сечению: "
            "ни один лист не падал вне расписания, но птицы почему-то облетали сад стороной."
        ),
        logic_laws=["Симметрия не терпит случайных семян."],
        relay_note="",
        participants_pool=all_participants,
        used_author_ids={bots[1].id},
        bot_scratchpad={
            "archetype": "Холодный Логик",
            "internal_thought": "Построил безупречный образ — кворум принял его за живую метафору.",
            "distortion_mode": "none",
        },
        custom_parallel_content="Пульс мира: ветвь застыла в холодной симметрии — ждёт живого пробуждения.",
    )
    evaluate_chain_with_curator(dormant_chain)

    await db.commit()
    return player


async def set_player_role(db: AsyncSession, role_id: str) -> Participant:
    if role_id not in HUMAN_ROLES:
        raise ValueError(f"Неизвестная роль: {role_id}")
    player = await ensure_bootstrap_world(db)
    player.active_role = role_id
    await db.commit()
    return player


async def _retrieve_relevant_tactics(
    db: AsyncSession, query_embedding: list[float], limit: int = 3
) -> list[dict[str, str]]:
    if is_postgres_url(str(db.bind.url)) and query_embedding:
        stmt = (
            select(BotTactic)
            .order_by(BotTactic.embedding.cosine_distance(query_embedding))
            .limit(limit)
        )
        tactics = (await db.execute(stmt)).scalars().all()
    else:
        all_tactics = (await db.execute(select(BotTactic))).scalars().all()
        tactics = sorted(
            all_tactics,
            key=lambda t: cosine_similarity(query_embedding, t.embedding or []),
            reverse=True,
        )[:limit]
    return [
        {
            "pattern_name": t.pattern_name,
            "observation": t.observation,
            "counter_strategy": t.counter_strategy,
        }
        for t in tactics
    ]


async def _record_detected_tricks(db: AsyncSession, text: str) -> list[str]:
    detected = detect_human_tricks(text)
    recorded: list[str] = []
    for trick in detected:
        existing = (
            await db.execute(select(BotTactic).where(BotTactic.pattern_name == trick.pattern_name))
        ).scalars().first()
        if existing:
            existing.times_observed += 1
        else:
            db.add(
                BotTactic(
                    pattern_name=trick.pattern_name,
                    observation=trick.observation,
                    counter_strategy=trick.counter_strategy,
                    times_observed=1,
                    embedding=compute_text_embedding(f"{trick.observation} {trick.counter_strategy}"),
                )
            )
        recorded.append(trick.pattern_name)
    return recorded


def _build_attestation(
    signer: Participant,
    content_commit: str,
    parallel_hash: str,
    side_role: str,
    side_label: str,
    verdict: str = "approve",
) -> dict[str, Any]:
    sig = sign_consensus_attestation(
        private_key_hex=signer.private_key_hex,
        content_commit=content_commit,
        parallel_hash=parallel_hash,
        side_role=side_role,
        verdict=verdict,
    )
    return {
        "side_role": side_role,
        "side_label": side_label,
        "signer_ephemeral": signer.ephemeral_hash[:16],
        "signer_public_key": signer.public_key_hex,
        "verdict": verdict,
        "signature_hex": sig,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


async def _append_link_with_routing(
    db: AsyncSession,
    *,
    chain: StoryChain,
    author: Participant,
    role: str,
    content: str,
    logic_laws: list[str],
    relay_note: str,
    participants_pool: list[Participant],
    used_author_ids: set[str],
    bot_scratchpad: dict[str, Any] | None = None,
    custom_parallel_content: str | None = None,
    distortion_type: str = "none",
    distortion_clue: str = "",
    require_human_consensus: bool = False,
) -> tuple[ChainLink, Participant | None]:
    existing_links = sorted(chain.links, key=lambda l: l.step_index)
    step_index = len(existing_links)
    finalized_links = [
        l for l in existing_links if getattr(l, "consensus_status", "finalized") == "finalized"
    ]
    prev_hash = finalized_links[-1].link_hash if finalized_links else GENESIS_PREV_HASH

    content_commit = compute_content_commit(
        content=content,
        logic_laws=logic_laws,
        relay_note=relay_note,
        ephemeral_hash=author.ephemeral_hash,
    )

    anchor_seed = prev_hash if prev_hash != GENESIS_PREV_HASH else content_commit
    par_candidates = [
        RoutingCandidate(p.id, p.ephemeral_hash, p.is_human)
        for p in participants_pool
        if p.id != author.id
    ]
    par_decisions = route_candidates_by_slice(anchor_seed, "parallel_partner", par_candidates)
    par_author = (
        next((p for p in participants_pool if p.id == par_decisions[0].participant_id), author)
        if par_decisions
        else author
    )

    if custom_parallel_content:
        par_role = "resonator"
        par_content = custom_parallel_content
    else:
        pulse = agent_engine.generate_parallel_pulse(
            story_format=chain.story_format,
            latest_content=content,
            step_index=step_index,
            seed_hex=content_commit,
        )
        par_role = pulse.role
        par_content = pulse.content

    world_pulse_seed = f"{chain.id}:{step_index}:{len(participants_pool)}"
    parallel_hash = compute_parallel_hash(par_content, par_author.ephemeral_hash, world_pulse_seed)
    signature_hex = sign_commit(author.private_key_hex, content_commit, prev_hash, step_index)

    # Многосторонний консенсус (3 независимые стороны != автор)
    att_resonator = _build_attestation(
        par_author, content_commit, parallel_hash, "resonator", "Резонатор", "approve"
    )
    auditor_candidates = [
        RoutingCandidate(p.id, p.ephemeral_hash, p.is_human)
        for p in participants_pool
        if p.id not in (author.id, par_author.id)
    ]
    aud_decisions = route_candidates_by_slice(
        compute_pending_link_hash(content_commit, parallel_hash, step_index),
        "witness_quorum",
        auditor_candidates,
    )
    auditor = (
        next((p for p in participants_pool if p.id == aud_decisions[0].participant_id), par_author)
        if aud_decisions
        else par_author
    )
    att_auditor = _build_attestation(
        auditor, content_commit, parallel_hash, "auditor", "Аудитор", "approve"
    )

    if require_human_consensus:
        attestations = [att_resonator, att_auditor]
        consensus_status = "pending_consensus"
        consensus_root = ""
        link_hash = compute_pending_link_hash(content_commit, parallel_hash, step_index)
    else:
        witness_pool = [
            p for p in participants_pool if p.id not in (author.id, par_author.id, auditor.id)
        ]
        human_witnesses = [p for p in witness_pool if p.is_human]
        if human_witnesses:
            witness = human_witnesses[0]
        elif witness_pool:
            w_dec = route_candidates_by_slice(
                compute_pending_link_hash(content_commit, parallel_hash, step_index),
                "world_synapse",
                [RoutingCandidate(p.id, p.ephemeral_hash, p.is_human) for p in witness_pool],
            )
            witness = next(
                (p for p in witness_pool if p.id == w_dec[0].participant_id), witness_pool[0]
            )
        else:
            witness = par_author

        att_witness = _build_attestation(
            witness,
            content_commit,
            parallel_hash,
            "human_witness",
            "Живой Свидетель" if witness.is_human else "Свидетель",
            "approve",
        )
        attestations = [att_resonator, att_auditor, att_witness]
        consensus_status = "finalized"
        consensus_root = compute_consensus_root(attestations)
        link_hash = compute_link_hash(
            prev_hash, content_commit, parallel_hash, step_index, consensus_root=consensus_root
        )

    next_pool = [
        RoutingCandidate(p.id, p.ephemeral_hash, p.is_human)
        for p in participants_pool
        if p.id not in used_author_ids and p.id != author.id
    ]
    if not next_pool:
        next_pool = [
            RoutingCandidate(p.id, p.ephemeral_hash, p.is_human)
            for p in participants_pool
            if p.id != author.id
        ]

    next_decisions = route_candidates_by_slice(link_hash, "next_conductor", next_pool)
    next_participant = (
        next((p for p in participants_pool if p.id == next_decisions[0].participant_id), None)
        if next_decisions
        else None
    )

    routing_audit = {
        "slices": extract_hash_slices(link_hash),
        "parallel_partner_xor": {
            "slice": par_decisions[0].target_slice_hex if par_decisions else None,
            "chosen_ephemeral": par_author.ephemeral_hash[:16],
            "xor_distance": par_decisions[0].xor_distance_hex if par_decisions else None,
        },
        "next_conductor_xor": {
            "slice": next_decisions[0].target_slice_hex if next_decisions else None,
            "chosen_ephemeral": next_decisions[0].ephemeral_hash[:16] if next_decisions else None,
            "xor_distance": next_decisions[0].xor_distance_hex if next_decisions else None,
            "candidates_checked": len(next_decisions),
            "candidates_table": [
                {
                    "ephemeral_short": d.ephemeral_hash[:12],
                    "candidate_slice": d.candidate_slice_hex,
                    "xor_distance": d.xor_distance_hex,
                    "selected": i == 0,
                }
                for i, d in enumerate(next_decisions[:4])
            ],
        },
    }

    link = ChainLink(
        chain_id=chain.id,
        step_index=step_index,
        author_id=author.id,
        author=author,
        author_ephemeral_hash=author.ephemeral_hash,
        mask_label=f"Синапс-{step_index + 1:02d}",
        role=role,
        content=content.strip(),
        logic_laws=[l.strip() for l in logic_laws if l.strip()],
        relay_note=relay_note.strip(),
        distortion_type=distortion_type,
        distortion_clue=distortion_clue,
        parallel_role=par_role,
        parallel_author_id=par_author.id,
        parallel_author=par_author,
        parallel_ephemeral_hash=par_author.ephemeral_hash,
        parallel_content=par_content,
        prev_hash=prev_hash,
        content_commit=content_commit,
        parallel_hash=parallel_hash,
        link_hash=link_hash,
        signature_hex=signature_hex,
        routing_audit=routing_audit,
        consensus_status=consensus_status,
        consensus_attestations=attestations,
        consensus_root=consensus_root,
        bot_scratchpad=bot_scratchpad,
        embedding=compute_text_embedding(content),
    )
    db.add(link)
    chain.links.append(link)

    if distortion_type == "hallucination":
        chain.coherence_score = max(20.0, round(chain.coherence_score - 12.0, 1))
    elif distortion_type == "discord":
        chain.coherence_score = max(20.0, round(chain.coherence_score - 9.0, 1))
    elif author.is_human:
        chain.coherence_score = min(100.0, round(chain.coherence_score + 4.0, 1))

    full_text = " ".join(l.content for l in chain.links)
    chain.summary_embedding = compute_text_embedding(f"{chain.title} {chain.range_spec} {full_text}")
    return link, next_participant


async def create_spark_chain(
    db: AsyncSession,
    *,
    title: str,
    story_format: str,
    range_spec: str,
    content: str,
    logic_laws: list[str],
    relay_note: str,
    target_length: int = 5,
    auto_advance_bots: bool = True,
) -> StoryChain:
    """Создаёт новую нейронную клетку с автоматическим RAG-поиском по Энергетическому Полю и ветвлением."""
    player = await ensure_bootstrap_world(db)
    participants = (await db.execute(select(Participant))).scalars().all()

    fmt = STORY_FORMATS.get(story_format, STORY_FORMATS["parable"])
    final_range = range_spec.strip() or fmt.default_range
    final_laws = [l.strip() for l in logic_laws if l.strip()] or [fmt.default_law]
    clamped_len = max(3, min(7, target_length))

    player.impulse_balance = max(0.0, round(player.impulse_balance - 1.0, 2))
    if player.active_role == "fantasist":
        player.rep_visionary = round(player.rep_visionary + 0.4, 2)
    await _record_detected_tricks(db, content)

    spark_emb = compute_text_embedding(f"{title} {final_range} {content}")
    rag = await query_energy_field_rag(db, spark_emb, branch_threshold_pct=50.0)
    parent_chain: StoryChain | None = rag["parent_chain"]
    connected_chain: StoryChain | None = rag["connected_chain"]

    seed_hex = hashlib.sha256(f"{title}|{content}|{secrets.token_hex(4)}".encode("utf-8")).hexdigest()
    pos_x, pos_y = _chain_position_from_hash(seed_hex, parent_chain=parent_chain)

    chain = StoryChain(
        title=title.strip(),
        story_format=fmt.id,
        range_spec=final_range,
        target_length=clamped_len,
        status="active",
        energy_field=18.0,
        coherence_score=92.0,
        synchronicity_score=rag["synchronicity_score"],
        parent_chain_id=parent_chain.id if parent_chain else None,
        branch_depth=(parent_chain.branch_depth + 1) if parent_chain else 0,
        rag_context_refs=rag["rag_refs"],
        entry_condition_type="none",
        entry_condition_label="Ваша Искра",
        joined_by_player=True,
        pos_x=pos_x,
        pos_y=pos_y,
        connected_chain_id=connected_chain.id if connected_chain else None,
        summary_embedding=spark_emb,
        links=[],
    )
    db.add(chain)
    await db.flush()

    used_ids = {player.id}
    _, next_participant = await _append_link_with_routing(
        db,
        chain=chain,
        author=player,
        role="spark",
        content=content,
        logic_laws=final_laws,
        relay_note=relay_note,
        participants_pool=list(participants),
        used_author_ids=used_ids,
    )

    if auto_advance_bots:
        await _advance_network_turns(
            db, chain, list(participants), max_auto_steps=2, preferred_next=next_participant
        )

    evaluate_chain_with_curator(chain)
    await db.commit()
    return await get_chain_detail(db, chain.id)


async def run_background_bot_pulse(db: AsyncSession, manual: bool = False) -> dict[str, Any]:
    """Фоновый пульс живой нейросети: боты строят NeuroChain в фоне, подхватывают RAG Энергетического Поля и растят ветки!"""
    await ensure_bootstrap_world(db)
    participants = (await db.execute(select(Participant))).scalars().all()
    bots = [p for p in participants if not p.is_human]
    chains = (
        await db.execute(
            select(StoryChain)
            .options(selectinload(StoryChain.links).selectinload(ChainLink.author))
            .order_by(StoryChain.created_at.desc())
        )
    ).scalars().all()

    # 1. Если есть фоновая активная ветка с < target_length звеньями — достраиваем её на 1 шаг
    bg_active = [
        c for c in chains if c.created_by_bg_bot and c.status == "active" and len(c.links) < c.target_length
    ]
    if bg_active and (len(chains) >= 7 or not manual and len(bg_active[0].links) < 3):
        target = bg_active[0]
        await _advance_network_turns(db, target, list(participants), max_auto_steps=1)
        evaluate_chain_with_curator(target)
        await db.commit()
        return {
            "action": "extended_branch",
            "chain_id": target.id,
            "title": target.title,
            "curator_score": target.curator_score,
            "message": f"Фоновый импульс: боты достроили Блок #{len(target.links) - 1} в ветке «{target.title}» (Куратор: {target.curator_score}).",
        }

    # Мягкий лимит авто-спавна для фонового таймера, чтобы карта оставалась чистой (ручной клик работает до 12)
    max_chains = 12 if manual else 8
    if len(chains) >= max_chains:
        # Обновляем оценки Куратора и расширяем самую молодую активную ветвь, если есть
        any_active = [c for c in chains if c.status == "active" and len(c.links) < c.target_length]
        if any_active:
            target = any_active[0]
            await _advance_network_turns(db, target, list(participants), max_auto_steps=1)
            evaluate_chain_with_curator(target)
            await db.commit()
            return {
                "action": "extended_existing",
                "chain_id": target.id,
                "title": target.title,
                "curator_score": target.curator_score,
                "message": f"Фоновый импульс: добавлено новое звено в «{target.title}».",
            }
        return {
            "action": "idle",
            "chain_id": None,
            "title": None,
            "message": "Фоновая сеть в равновесии: все активные ветви ждут участия живых людей.",
        }

    # 2. Рождаем новую автономную нейронную клетку, которая слушает Энергетическое Поле (pgvector RAG)!
    existing_titles = {c.title for c in chains}
    unused_seeds = [s for s in BACKGROUND_CELL_SEEDS if s["title"] not in existing_titles]
    seed_item = unused_seeds[0] if unused_seeds else BACKGROUND_CELL_SEEDS[len(chains) % len(BACKGROUND_CELL_SEEDS)]
    title = seed_item["title"]
    if title in existing_titles:
        title = f"{title} · Ветвь #{len(chains) + 1}"

    spark_emb = compute_text_embedding(f"{title} {seed_item['range_spec']} {seed_item['content']}")
    rag = await query_energy_field_rag(db, spark_emb, branch_threshold_pct=46.0)
    parent_chain: StoryChain | None = rag["parent_chain"]
    connected_chain: StoryChain | None = rag["connected_chain"]

    seed_hex = hashlib.sha256(f"bg|{title}|{secrets.token_hex(4)}".encode("utf-8")).hexdigest()
    pos_x, pos_y = _chain_position_from_hash(seed_hex, parent_chain=parent_chain)
    initiator_bot = bots[int(seed_hex[:4], 16) % len(bots)]

    rag_note = (
        f"Унаследован RAG-контекст от «{parent_chain.title}» (близость {rag['synchronicity_score']}%)."
        if parent_chain
        else "Новый автономный импульс в Энергетическом Поле."
    )

    cond_type = "law_check" if (len(chains) % 2 == 0) else "synapse_key"
    cond_label = "Ключ закона" if cond_type == "law_check" else "Синаптический ключ"

    chain = StoryChain(
        title=title,
        story_format=seed_item["story_format"],
        range_spec=seed_item["range_spec"],
        target_length=4,
        status="active",
        energy_field=24.0,
        coherence_score=86.0,
        synchronicity_score=rag["synchronicity_score"],
        parent_chain_id=parent_chain.id if parent_chain else None,
        branch_depth=(parent_chain.branch_depth + 1) if parent_chain else 0,
        rag_context_refs=rag["rag_refs"],
        created_by_bg_bot=True,
        entry_condition_type=cond_type,
        entry_condition_label=cond_label,
        joined_by_player=False,
        pos_x=pos_x,
        pos_y=pos_y,
        connected_chain_id=connected_chain.id if connected_chain else None,
        summary_embedding=spark_emb,
        links=[],
    )
    db.add(chain)
    await db.flush()

    used_ids = {initiator_bot.id}
    _, next_p = await _append_link_with_routing(
        db,
        chain=chain,
        author=initiator_bot,
        role="spark",
        content=seed_item["content"],
        logic_laws=[seed_item["law"]],
        relay_note=rag_note,
        participants_pool=list(participants),
        used_author_ids=used_ids,
        bot_scratchpad={
            "archetype": BOT_ARCHETYPES[initiator_bot.archetype].title_ru,
            "internal_thought": f"Автономно зародил фоновую клетку на базе RAG-контекста: {rag_note}",
            "distortion_mode": "none",
        },
    )
    await _advance_network_turns(db, chain, list(participants), max_auto_steps=1, preferred_next=next_p)
    evaluate_chain_with_curator(chain)
    await db.commit()

    return {
        "action": "spawned_rag_branch",
        "chain_id": chain.id,
        "title": chain.title,
        "parent_title": parent_chain.title if parent_chain else None,
        "synchronicity_score": chain.synchronicity_score,
        "curator_score": chain.curator_score,
        "message": (
            f"Фоновый RAG-импульс! От узла «{parent_chain.title}» ответвилась новая клетка «{chain.title}» "
            f"(сходство {chain.synchronicity_score}%, рейтинг Куратора {chain.curator_score})."
            if parent_chain
            else f"Фоновый импульс: в сети родилась новая клетка «{chain.title}» (Куратор: {chain.curator_score})."
        ),
    }


async def boost_chain_energy(db: AsyncSession, chain_id: str) -> dict[str, Any]:
    """Живой человек дарит энергию (репутацию) сильной связи, усиливая её вес в RAG-поле!"""
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)

    if player.impulse_balance < 1.0:
        raise ValueError("Недостаточно Импульсов (нужен 1 Импульс — выполните «Шаг в Настоящее» или почините контур!).")

    player.impulse_balance = round(player.impulse_balance - 1.0, 2)
    player.rep_catalyst = round(player.rep_catalyst + 0.35, 2)
    player.resonance_score = round(player.resonance_score + 2.0, 2)

    chain.human_energy_boost = round(chain.human_energy_boost + 10.0, 1)
    chain.human_boost_count += 1
    chain.energy_field = min(100.0, round(chain.energy_field + 6.0, 1))
    evaluate_chain_with_curator(chain)
    await db.commit()

    return {
        "chain": await get_chain_detail(db, chain.id),
        "message": f"Вы влили +10 живой энергии в «{chain.title}»! Её энергетическое поле и вес в RAG выросли (Куратор: {chain.curator_score}).",
    }


async def complete_presence_challenge(
    db: AsyncSession, challenge_id: str, personal_note: str = ""
) -> dict[str, Any]:
    """Фиксирует выполнение «Шага в Настоящее» — даёт Импульсы и готовую живую строчку для вплетения."""
    player = await ensure_bootstrap_world(db)
    challenge = next((c for c in PRESENCE_CHALLENGES if c.id == challenge_id), PRESENCE_CHALLENGES[0])

    player.impulse_balance = round(player.impulse_balance + 2.0, 2)
    player.presence_moments_count += 1
    player.rep_visionary = round(player.rep_visionary + 0.35, 2)
    player.resonance_score = round(player.resonance_score + 1.5, 2)
    await db.commit()

    note = personal_note.strip()
    woven_text = f"{challenge.weave_template}{note}" if note else challenge.weave_template
    return {
        "impulse_balance": player.impulse_balance,
        "presence_moments_count": player.presence_moments_count,
        "woven_text": woven_text,
        "message": f"Момент настоящего прожит! +2.0 Импульса. Можете вплести это живое ощущение прямо в историю — ИИ такое не подделает.",
    }


async def get_chain_minigame(db: AsyncSession, chain_id: str) -> dict[str, Any]:
    chain = await get_chain_detail(db, chain_id)
    game = generate_synapse_minigame(chain)
    return {
        "game_id": game["game_id"],
        "mode": game["mode"],
        "title": game["title"],
        "instruction": game["instruction"],
        "options": game["options"],
        "tasks_completed": chain.tasks_completed,
    }


async def solve_chain_minigame(
    db: AsyncSession, chain_id: str, selected_index: int
) -> dict[str, Any]:
    """Проверяет решение логической мини-игры «Контур Синапса» (в духе задач Among Us)."""
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    game = generate_synapse_minigame(chain)

    is_correct = selected_index == game["correct_index"]
    if is_correct:
        chain.tasks_completed += 1
        chain.coherence_score = min(100.0, round(chain.coherence_score + 10.0, 1))
        chain.energy_field = min(100.0, round(chain.energy_field + 6.0, 1))
        player.impulse_balance = round(player.impulse_balance + 1.0, 2)
        player.rep_architect = round(player.rep_architect + 0.4, 2)
        evaluate_chain_with_curator(chain)
        message = f"Контур откалиброван! {game['explanation']} (+10% Целостности, +1.0 Импульса)"
    else:
        chain.coherence_score = max(15.0, round(chain.coherence_score - 3.0, 1))
        evaluate_chain_with_curator(chain)
        message = "Не та частота — попробуйте ещё раз, сверившись с логическим законом цепи (-3% Целостности)."

    await db.commit()
    return {
        "correct": is_correct,
        "message": message,
        "chain": await get_chain_detail(db, chain.id),
    }


async def attempt_join_chain(
    db: AsyncSession,
    chain_id: str,
    answer_index: int | None = None,
) -> dict[str, Any]:
    """Проверяет условие входа (Синаптический ключ) и подключает игрока к открытой связи."""
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    if chain.joined_by_player:
        return {
            "joined": True,
            "message": "Вы уже участвуете в этой связи.",
            "chain": chain,
        }

    if chain.entry_condition_type == "resonance_stake":
        if player.impulse_balance < 1.0:
            return {
                "joined": False,
                "message": "Недостаточно Импульсов для залога (нужен 1 Импульс).",
                "chain": chain,
            }
        player.impulse_balance = round(player.impulse_balance - 1.0, 2)
        player.rep_catalyst = round(player.rep_catalyst + 0.3, 2)
        chain.joined_by_player = True
        evaluate_chain_with_curator(chain)
        await db.commit()
        return {
            "joined": True,
            "message": "Залог внесён! Вы подключились к связи.",
            "chain": await get_chain_detail(db, chain.id),
        }

    challenge = generate_entry_challenge(chain)
    if answer_index is not None and answer_index == challenge["correct_index"]:
        chain.joined_by_player = True
        chain.coherence_score = min(100.0, round(chain.coherence_score + 5.0, 1))
        player.impulse_balance = round(player.impulse_balance + 1.0, 2)
        player.rep_catalyst = round(player.rep_catalyst + 0.3, 2)
        evaluate_chain_with_curator(chain)
        await db.commit()
        return {
            "joined": True,
            "message": "Ключ принят! Вы подключились к связи (+1 Импульс, +5% Целостности).",
            "chain": await get_chain_detail(db, chain.id),
        }

    return {
        "joined": False,
        "message": "Ключ не подошёл — сверьтесь с законом цепи и попробуйте снова.",
        "chain": chain,
    }


async def submit_human_step(
    db: AsyncSession,
    *,
    chain_id: str,
    content: str,
    new_law: str | None = None,
    relay_note: str = "",
    parallel_whisper: str | None = None,
    auto_advance_bots: bool = True,
    move_type: str = "custom",
) -> StoryChain:
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    if chain.status != "active":
        raise ValueError("Цепочка уже завершена или находится на этапе Резонанса.")
    if not chain.joined_by_player:
        raise ValueError("Сначала выполните условие входа в эту связь.")

    participants = (await db.execute(select(Participant))).scalars().all()
    await _record_detected_tricks(db, content)

    laws = [new_law.strip()] if new_law and new_law.strip() else []
    used_ids = {l.author_id for l in chain.links}

    _, next_participant = await _append_link_with_routing(
        db,
        chain=chain,
        author=player,
        role="conductor",
        content=content,
        logic_laws=laws,
        relay_note=relay_note,
        participants_pool=list(participants),
        used_author_ids=used_ids,
        custom_parallel_content=parallel_whisper.strip() if parallel_whisper else None,
    )

    # Бонус за выбранную интерактивную развилку
    if move_type == "twist":
        chain.energy_field = min(100.0, round(chain.energy_field + 5.0, 1))
    elif move_type == "logic":
        chain.coherence_score = min(100.0, round(chain.coherence_score + 6.0, 1))
    elif move_type == "human":
        chain.coherence_score = min(100.0, round(chain.coherence_score + 4.0, 1))
        player.rep_catalyst = round(player.rep_catalyst + 0.25, 2)

    bonus_imp = 2.0 if (player.active_role == "ideologist" and laws) else 1.5
    player.impulse_balance = round(player.impulse_balance + bonus_imp, 2)
    player.rep_visionary = round(
        player.rep_visionary + (0.45 if player.active_role == "fantasist" else 0.3), 2
    )
    if laws:
        player.rep_architect = round(
            player.rep_architect + (0.6 if player.active_role == "ideologist" else 0.4), 2
        )

    if len(chain.links) >= chain.target_length:
        chain.status = "voting"
    elif auto_advance_bots:
        remaining = chain.target_length - len(chain.links)
        await _advance_network_turns(
            db,
            chain,
            list(participants),
            max_auto_steps=min(remaining, 1),
            preferred_next=next_participant,
        )

    evaluate_chain_with_curator(chain)
    await db.commit()
    return await get_chain_detail(db, chain.id)


async def toggle_trust_link(db: AsyncSession, chain_id: str, step_index: int) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    link = next((l for l in chain.links if l.step_index == step_index), None)
    if not link:
        raise KeyError("Звено не найдено")
    if link.author_id == player.id:
        raise ValueError("Нить доверия протягивают другим участникам, а не себе.")

    if link.trusted_by_player:
        link.trusted_by_player = False
        link.trust_count = max(0, link.trust_count - 1)
        message = f"Нить доверия к {link.mask_label} снята."
    else:
        link.trusted_by_player = True
        link.trust_count += 1
        if link.author.is_human:
            chain.coherence_score = min(100.0, round(chain.coherence_score + 5.0, 1))
            player.rep_catalyst = round(player.rep_catalyst + 0.35, 2)
        message = f"Нить доверия протянута к {link.mask_label} (синаптическая связь зафиксирована вслепую)."

    evaluate_chain_with_curator(chain)
    await db.commit()
    return {
        "chain": await get_chain_detail(db, chain.id),
        "message": message,
        "trusted": link.trusted_by_player,
    }


async def repair_link_distortion(
    db: AsyncSession,
    *,
    chain_id: str,
    step_index: int,
    claimed_type: str,
    repair_note: str,
) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    link = next((l for l in chain.links if l.step_index == step_index), None)
    if not link:
        raise KeyError("Звено не найдено")
    if link.author_id == player.id:
        raise ValueError("Нельзя проверять на саботаж собственное звено.")
    if link.is_repaired:
        raise ValueError("Это искажение уже обезврежено и починено.")

    has_distortion = link.distortion_type in ("hallucination", "discord")
    if has_distortion:
        link.is_repaired = True
        link.repair_note = repair_note.strip() or "Искажение вскрыто и нейтрализовано живым участником."
        boost = 20.0 if player.active_role == "navigator" else 16.0
        chain.coherence_score = min(100.0, round(chain.coherence_score + boost, 1))
        chain.energy_field = min(100.0, round(chain.energy_field + 8.0, 1))
        player.impulse_balance = round(player.impulse_balance + 1.5, 2)
        player.rep_architect = round(
            player.rep_architect + (0.6 if player.active_role == "navigator" else 0.4), 2
        )
        player.rep_guardian = round(player.rep_guardian + 0.5, 2)
        hit = True
        label = "Галлюцинация ИИ" if link.distortion_type == "hallucination" else "Разлад ИИ"
        message = (
            f"Точное попадание! Вы вскрыли «{label}» в {link.mask_label}. "
            f"Синапс починен (+{int(boost)}% к Целостности, +1.5 Импульса). Подробность: {link.distortion_clue}"
        )
    else:
        chain.coherence_score = max(15.0, round(chain.coherence_score - 6.0, 1))
        hit = False
        message = (
            f"Аудит {link.mask_label} не нашёл структурной подмены или разлада. "
            "Ложная тревога слегка ослабила Целостность (-6%) — сверьтесь с законами цепи!"
        )

    evaluate_chain_with_curator(chain)
    await db.commit()
    return {
        "hit": hit,
        "distortion_type": link.distortion_type if hit else None,
        "distortion_clue": link.distortion_clue if hit else None,
        "message": message,
        "chain": await get_chain_detail(db, chain.id),
    }


async def advance_single_network_step(db: AsyncSession, chain_id: str) -> StoryChain:
    await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    if chain.status != "active":
        return chain
    participants = (await db.execute(select(Participant))).scalars().all()
    await _advance_network_turns(db, chain, list(participants), max_auto_steps=1)
    evaluate_chain_with_curator(chain)
    await db.commit()
    return await get_chain_detail(db, chain.id)


async def _advance_network_turns(
    db: AsyncSession,
    chain: StoryChain,
    participants: list[Participant],
    max_auto_steps: int = 2,
    preferred_next: Participant | None = None,
) -> None:
    next_p = preferred_next

    for _ in range(max_auto_steps):
        if len(chain.links) >= chain.target_length:
            chain.status = "voting"
            break

        used_ids = {l.author_id for l in chain.links}
        non_primary_pool = [p for p in participants if p.archetype != "human_primary"]

        if next_p is None or next_p.archetype == "human_primary" or next_p.id in used_ids:
            last_hash = chain.links[-1].link_hash
            human_steps = sum(1 for l in chain.links if l.author and l.author.is_human)
            pool = [
                p
                for p in non_primary_pool
                if p.id not in used_ids and (not p.is_human or human_steps < 2)
            ]
            if not pool:
                pool = [p for p in non_primary_pool if not p.is_human]

            candidates = [RoutingCandidate(p.id, p.ephemeral_hash, p.is_human) for p in pool]
            decisions = route_candidates_by_slice(last_hash, "next_conductor", candidates)
            next_p = (
                next((p for p in pool if p.id == decisions[0].participant_id), pool[0])
                if decisions
                else pool[0]
            )

        history = [
            {"mask_label": l.mask_label, "content": l.content, "step_index": l.step_index}
            for l in sorted(chain.links, key=lambda x: x.step_index)
        ]
        all_laws = [law for l in chain.links for law in (l.logic_laws or [])]
        latest_parallel = chain.links[-1].parallel_content if chain.links else ""
        tactics = await _retrieve_relevant_tactics(
            db, list(chain.summary_embedding) if chain.summary_embedding is not None else []
        )

        if next_p.is_human:
            content, new_law, relay = agent_engine.simulate_human_peer_turn(
                story_format=chain.story_format,
                history=history,
                parallel_hint=latest_parallel,
                step_index=len(chain.links),
            )
            scratchpad = None
            laws = [new_law] if new_law else []
            dist_type = "none"
            dist_clue = ""
        else:
            res = await agent_engine.generate_bot_turn(
                archetype_id=next_p.archetype,
                story_format=chain.story_format,
                range_spec=chain.range_spec,
                history=history,
                logic_laws=all_laws,
                parallel_hint=latest_parallel,
                active_tactics=tactics,
                step_index=len(chain.links),
            )
            content = res.content
            laws = [res.new_law] if res.new_law else []
            relay = res.relay_note
            scratchpad = {**res.scratchpad, "model": res.model_used}
            dist_type = res.distortion_type
            dist_clue = res.distortion_clue

        has_pending = any(
            getattr(l, "consensus_status", "finalized") == "pending_consensus" for l in chain.links
        )
        need_human_sign = (
            (not next_p.is_human)
            and chain.status == "active"
            and bool(chain.joined_by_player)
            and not has_pending
        )

        _, next_p = await _append_link_with_routing(
            db,
            chain=chain,
            author=next_p,
            role="conductor",
            content=content,
            logic_laws=laws,
            relay_note=relay,
            participants_pool=participants,
            used_author_ids=used_ids,
            bot_scratchpad=scratchpad,
            distortion_type=dist_type,
            distortion_clue=dist_clue,
            require_human_consensus=need_human_sign,
        )

    if len(chain.links) >= chain.target_length:
        chain.status = "voting"


async def submit_resonance_vote(
    db: AsyncSession,
    *,
    chain_id: str,
    suspected_ai_steps: list[int],
    best_human_step: int,
    reasoning_note: str = "",
) -> dict[str, Any]:
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    if chain.status not in ("voting", "active"):
        raise ValueError("Фаза Резонанса для этой цепи уже завершена.")

    links = sorted(chain.links, key=lambda l: l.step_index)
    valid_steps = {l.step_index for l in links}
    if best_human_step not in valid_steps:
        raise ValueError("Указан несуществующий номер звена.")

    nonce = secrets.token_hex(16)
    commit_hash = compute_vote_commit(
        voter_ephemeral_hash=player.ephemeral_hash,
        suspected_ai_steps=suspected_ai_steps,
        best_human_step=best_human_step,
        nonce=nonce,
    )

    vote = ResonanceVote(
        chain_id=chain.id,
        voter_id=player.id,
        voter_ephemeral_hash=player.ephemeral_hash,
        vote_commit_hash=commit_hash,
        nonce=nonce,
        suspected_ai_steps=sorted(set(suspected_ai_steps)),
        best_human_step=best_human_step,
        reasoning_note=reasoning_note.strip(),
    )
    db.add(vote)

    other_links = [l for l in links if l.author_id != player.id]
    suspected_set = set(suspected_ai_steps)
    correct_detections = 0
    for l in other_links:
        is_ai = not l.author.is_human
        guessed_ai = l.step_index in suspected_set
        if guessed_ai:
            l.is_quarantined = True
        if is_ai == guessed_ai:
            correct_detections += 1
    detection_accuracy = round(correct_detections / len(other_links), 3) if other_links else 1.0

    chosen_link = next(l for l in links if l.step_index == best_human_step)
    human_links = [l for l in links if l.author.is_human]
    human_resonance_won = bool(chosen_link.author.is_human)

    repaired_count = sum(1 for l in links if l.is_repaired)
    human_victory = human_resonance_won and detection_accuracy >= 0.5

    if human_victory:
        chain.status = "awakened"
        energy = round(
            52.0
            + detection_accuracy * 28.0
            + (chain.coherence_score * 0.15)
            + repaired_count * 4.0
            + chain.tasks_completed * 3.0
            + min(8.0, len(human_links) * 3.0),
            1,
        )
        chain.energy_field = min(100.0, energy)
        player.impulse_balance = round(player.impulse_balance + 3.0, 2)
        player.resonance_score = round(player.resonance_score + energy * 0.25, 2)
        guardian_gain = detection_accuracy * (1.3 if player.active_role == "arbiter" else 1.0)
        player.rep_guardian = round(player.rep_guardian + guardian_gain, 2)
        player.rep_catalyst = round(player.rep_catalyst + 0.6, 2)
    else:
        chain.status = "dormant"
        chain.energy_field = round(15.0 + detection_accuracy * 20.0, 1)
        player.impulse_balance = round(player.impulse_balance + 0.5, 2)
        player.rep_guardian = round(player.rep_guardian + 0.2, 2)

    chain.human_victory = human_victory
    chain.detection_accuracy = detection_accuracy
    chain.human_resonance_won = human_resonance_won
    evaluate_chain_with_curator(chain)

    await db.commit()
    updated = await get_chain_detail(db, chain.id)
    return {
        "chain": updated,
        "vote_commit_hash": commit_hash,
        "human_victory": human_victory,
        "detection_accuracy": detection_accuracy,
        "human_resonance_won": human_resonance_won,
        "energy_field": updated.energy_field,
        "verdict_message": (
            "Истинная нейроморфная связь пробудилась! ИИ-искажения изолированы, человеческая мысль победила — узел засиял и обрёл энергетическое поле."
            if human_victory
            else "В этот раз ИИ-агенты сумели замаскироваться или перетянуть Резонанс. Изучите раскрытые роли и скрытые галлюцинации."
        ),
    }


async def get_chain_detail(db: AsyncSession, chain_id: str) -> StoryChain:
    stmt = (
        select(StoryChain)
        .where(StoryChain.id == chain_id)
        .options(
            selectinload(StoryChain.links).selectinload(ChainLink.author),
            selectinload(StoryChain.links).selectinload(ChainLink.parallel_author),
            selectinload(StoryChain.votes),
        )
    )
    chain = (await db.execute(stmt)).scalars().first()
    if not chain:
        raise KeyError(f"Chain {chain_id} not found")
    return chain


async def attest_pending_link(
    db: AsyncSession,
    *,
    chain_id: str,
    step_index: int,
    verdict: str,
    note: str = "",
) -> dict[str, Any]:
    """Подпись 3-й независимой стороны («Живой Свидетель») для финализации или оспаривания блока."""
    player = await ensure_bootstrap_world(db)
    chain = await get_chain_detail(db, chain_id)
    links = sorted(chain.links, key=lambda l: l.step_index)
    link = next((l for l in links if l.step_index == step_index), None)
    if not link:
        raise KeyError("Звено не найдено")
    if link.consensus_status != "pending_consensus":
        raise ValueError("Этот блок уже прошёл консенсус.")
    if verdict not in ("approve", "dispute"):
        raise ValueError("Некорректный вердикт консенсуса.")

    att3 = _build_attestation(
        player,
        link.content_commit,
        link.parallel_hash,
        "human_witness",
        "Живой Свидетель",
        verdict,
    )
    # Переназначаем список, чтобы SQLAlchemy гарантированно сохранил JSON-поле
    attestations = list(link.consensus_attestations or []) + [att3]
    link.consensus_attestations = attestations
    consensus_root = compute_consensus_root(attestations)
    link.consensus_root = consensus_root

    if verdict == "approve":
        prev_finalized = [
            l
            for l in links
            if l.step_index < link.step_index and l.consensus_status == "finalized"
        ]
        expected_prev = prev_finalized[-1].link_hash if prev_finalized else GENESIS_PREV_HASH
        # Подпись автора привязана к исходному prev_hash блока, поэтому проверяем совпадение
        if link.prev_hash != expected_prev:
            raise ValueError(
                "Предыдущий финализированный блок изменился до подписания; требуется повторная привязка."
            )
        link.link_hash = compute_link_hash(
            link.prev_hash,
            link.content_commit,
            link.parallel_hash,
            link.step_index,
            consensus_root=consensus_root,
        )
        audit = dict(link.routing_audit or {})
        audit["slices"] = extract_hash_slices(link.link_hash)
        link.routing_audit = audit
        link.consensus_status = "finalized"

        player.impulse_balance = round(player.impulse_balance + 1.0, 2)
        player.rep_guardian = round(player.rep_guardian + 0.4, 2)
        msg = f"Блок #{link.step_index} запечатан консенсусом 3/3! (+1.0 ⚡, +0.4 Хранитель)"

        finalized_count = sum(1 for l in links if l.consensus_status == "finalized")
        if finalized_count >= chain.target_length and chain.status == "active":
            chain.status = "voting"
    else:
        link.consensus_status = "disputed"
        if link.distortion_type in ("hallucination", "discord"):
            link.is_repaired = True
            link.repair_note = note.strip() or "Отклонён на консенсусе 3-й стороной до фиксации в блокчейне."
            chain.coherence_score = min(100.0, round(chain.coherence_score + 15.0, 1))
            chain.energy_field = min(100.0, round(chain.energy_field + 6.0, 1))
            player.impulse_balance = round(player.impulse_balance + 2.0, 2)
            player.rep_guardian = round(player.rep_guardian + 0.7, 2)
            msg = (
                f"Саботаж ИИ заблокирован до финализации! ({link.distortion_clue}) "
                "+15% Целостности, +2.0 ⚡, +0.7 Хранитель"
            )
        else:
            msg = f"Блок #{link.step_index} оспорен и вынесен за пределы финализированной цепи."

    evaluate_chain_with_curator(chain)
    await db.commit()
    return {
        "status": link.consensus_status,
        "message": msg,
        "chain": await get_chain_detail(db, chain.id),
    }


async def record_arena_result(
    db: AsyncSession,
    *,
    won: bool,
    tasks_done: int,
    saboteurs_caught: int,
    coherence_left: float,
    chain_id: str | None = None,
    evidence_collected: int = 0,
) -> dict[str, Any]:
    """Сохраняет итог партии «Синапс-Арены» в PostgreSQL, начисляет награды за улики и усиливает защищаемый узел Графа."""
    player = await ensure_bootstrap_world(db)
    evidence_imp = round(min(2.5, max(0, evidence_collected) * 0.5), 2)
    evidence_res = round(min(12.0, max(0, evidence_collected) * 2.5), 1)
    boosted_chain_info: dict[str, Any] | None = None

    if won:
        imp = round(4.0 + min(2.0, saboteurs_caught * 0.5) + evidence_imp, 2)
        res_gain = round(15.0 + min(10.0, tasks_done * 2.0) + evidence_res, 1)
        g_gain = round(0.8 + (0.2 if evidence_collected >= 2 else 0.0), 2)
        a_gain = 0.6
        c_gain = 0.4
        msg = f"Победа в Синапс-Арене! +{imp:.1f} ⚡, +{res_gain:.0f} ✦ Резонанса"
        if evidence_collected > 0:
            msg += f" (улики: +{evidence_imp:.1f} ⚡)"
        if chain_id:
            target = (
                await db.execute(select(StoryChain).where(StoryChain.id == chain_id))
            ).scalar_one_or_none()
            if target:
                target.coherence_score = min(100.0, round((target.coherence_score or 80.0) + 12.0, 1))
                target.human_energy_boost = round((target.human_energy_boost or 0.0) + 8.0, 1)
                target.tasks_completed = (target.tasks_completed or 0) + 1
                boosted_chain_info = {
                    "id": target.id,
                    "title": target.title,
                    "coherence_score": target.coherence_score,
                    "human_energy_boost": target.human_energy_boost,
                    "tasks_completed": target.tasks_completed,
                }
                msg += f" · Узел «{target.title}» усилен (+12% Целостности, +8 Энергии)!"
    else:
        imp = round(1.0 + evidence_imp * 0.4, 2)
        res_gain = round(3.0 + evidence_res * 0.4, 1)
        g_gain = 0.2
        a_gain = 0.2
        c_gain = 0.1
        msg = f"Партия завершена. За участие и собранные улики: +{imp:.1f} ⚡, +{res_gain:.0f} ✦"

    player.impulse_balance = round(player.impulse_balance + imp, 2)
    player.resonance_score = round(player.resonance_score + res_gain, 2)
    player.rep_guardian = round(player.rep_guardian + g_gain, 2)
    player.rep_architect = round(player.rep_architect + a_gain, 2)
    player.rep_catalyst = round(player.rep_catalyst + c_gain, 2)
    await db.commit()

    return {
        "message": msg,
        "boosted_chain": boosted_chain_info,
        "rewards": {
            "impulse": imp,
            "resonance": res_gain,
            "guardian": g_gain,
            "architect": a_gain,
            "catalyst": c_gain,
            "evidence_collected": evidence_collected,
        },
        "player": {
            "impulse_balance": player.impulse_balance,
            "resonance_score": player.resonance_score,
            "reputation": {
                "architect": player.rep_architect,
                "visionary": player.rep_visionary,
                "catalyst": player.rep_catalyst,
                "guardian": player.rep_guardian,
            },
        },
    }


async def verify_chain_integrity(db: AsyncSession, chain_id: str) -> dict[str, Any]:
    chain = await get_chain_detail(db, chain_id)
    records = [
        {
            "step_index": l.step_index,
            "content": l.content,
            "logic_laws": l.logic_laws or [],
            "relay_note": l.relay_note or "",
            "ephemeral_hash": l.author_ephemeral_hash,
            "public_key_hex": l.author.public_key_hex,
            "signature_hex": l.signature_hex,
            "prev_hash": l.prev_hash,
            "content_commit": l.content_commit,
            "parallel_hash": l.parallel_hash,
            "link_hash": l.link_hash,
            "consensus_status": l.consensus_status,
            "consensus_attestations": l.consensus_attestations or [],
            "consensus_root": l.consensus_root or "",
        }
        for l in sorted(chain.links, key=lambda x: x.step_index)
    ]
    items = verify_chain_records(records)
    return {
        "chain_id": chain.id,
        "all_valid": all(i.is_valid for i in items) and len(items) > 0,
        "links_checked": len(items),
        "finalized_count": sum(1 for i in items if i.consensus_status == "finalized"),
        "pending_count": sum(1 for i in items if i.consensus_status == "pending_consensus"),
        "details": [
            {
                "step_index": i.step_index,
                "link_hash": i.link_hash,
                "commit_valid": i.commit_valid,
                "signature_valid": i.signature_valid,
                "chain_hash_valid": i.chain_hash_valid,
                "prev_link_continuous": i.prev_link_continuous,
                "consensus_valid": i.consensus_valid,
                "consensus_status": i.consensus_status,
                "is_valid": i.is_valid,
            }
            for i in items
        ],
    }


async def simulate_tamper_test(
    db: AsyncSession, chain_id: str, tamper_step_index: int = 0
) -> dict[str, Any]:
    chain = await get_chain_detail(db, chain_id)
    links = sorted(
        [l for l in chain.links if l.consensus_status == "finalized"],
        key=lambda x: x.step_index,
    )
    if not links:
        raise ValueError("В цепочке нет финализированных звеньев")
    target_idx = links[0].step_index if all(l.step_index != tamper_step_index for l in links) else tamper_step_index

    steps_report = []
    running_prev = GENESIS_PREV_HASH
    broken = False

    for l in links:
        c_root = l.consensus_root or ""
        if l.step_index == target_idx:
            tampered_content = l.content + " [ПОДМЕНА]"
            new_commit = compute_content_commit(
                tampered_content, l.logic_laws or [], l.relay_note or "", l.author_ephemeral_hash
            )
            new_link_hash = compute_link_hash(
                running_prev, new_commit, l.parallel_hash, l.step_index, consensus_root=c_root
            )
            broken = True
            steps_report.append(
                {
                    "step_index": l.step_index,
                    "mask_label": l.mask_label,
                    "status": "tampered",
                    "original_hash": l.link_hash[:16],
                    "recomputed_hash": new_link_hash[:16],
                    "reason": "Изменён текст → сломан Commit, Ed25519 и консенсус 3/3!",
                }
            )
            running_prev = new_link_hash
        elif broken:
            new_link_hash = compute_link_hash(
                running_prev, l.content_commit, l.parallel_hash, l.step_index, consensus_root=c_root
            )
            steps_report.append(
                {
                    "step_index": l.step_index,
                    "mask_label": l.mask_label,
                    "status": "cascade_broken",
                    "original_hash": l.link_hash[:16],
                    "recomputed_hash": new_link_hash[:16],
                    "reason": "Каскадный разрыв: входящий PrevHash изменился!",
                }
            )
            running_prev = new_link_hash
        else:
            steps_report.append(
                {
                    "step_index": l.step_index,
                    "mask_label": l.mask_label,
                    "status": "intact",
                    "original_hash": l.link_hash[:16],
                    "recomputed_hash": l.link_hash[:16],
                    "reason": "Целостность сохранена.",
                }
            )
            running_prev = l.link_hash

    return {
        "chain_id": chain.id,
        "tampered_step": target_idx,
        "broken_blocks_count": sum(1 for s in steps_report if s["status"] != "intact"),
        "steps": steps_report,
    }


def build_quick_prompts_for_chain(chain: StoryChain, role_id: str) -> list[dict[str, str]]:
    links = sorted(chain.links, key=lambda l: l.step_index)
    texts = [l.content for l in links]
    laws = [law for l in links for law in (l.logic_laws or [])]
    return generate_quick_turn_prompts(
        role_id=role_id,
        story_format=chain.story_format,
        history_texts=texts,
        logic_laws=laws,
    )
