from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.agents.embeddings import cosine_similarity
from backend.db.engine import is_postgres_url
from backend.db.models import ChainLink, StoryChain

WORD_RE = re.compile(r"[а-яёa-z]{4,}", re.IGNORECASE)


# --- 1. «Вкус Настоящего»: Колода микро-раскрепощений ---


@dataclass(frozen=True)
class PresenceChallenge:
    id: str
    category: str
    title: str
    action_prompt: str
    weave_template: str


PRESENCE_CHALLENGES: list[PresenceChallenge] = [
    PresenceChallenge(
        id="window_three_details",
        category="Чувства момента",
        title="Три живые детали за окном",
        action_prompt="Отвлекитесь от экрана на 40 секунд. Посмотрите в окно или вокруг комнаты и найдите одну маленькую деталь света, тени или движения, которую не замечали всю неделю.",
        weave_template="Прямо сейчас, оторвав взгляд от суеты, он вдруг заметил живую деталь, которую раньше пропускал: ",
    ),
    PresenceChallenge(
        id="beautiful_cup_now",
        category="Снятие рамок",
        title="Красивая кружка без повода",
        action_prompt="Налейте себе воды или чая в ту самую кружку или стакан, который обычно «бережёте для особого случая». Особый случай — прямо сейчас.",
        weave_template="Он перестал ждать «особого дня» и просто сделал маленькую радость прямо посреди обычного вечера: ",
    ),
    PresenceChallenge(
        id="warm_message_debt",
        category="Маленькая смелость",
        title="Тёплое слово, которое откладывали",
        action_prompt="Вспомните человека, о котором давно тепло думали, но «не было времени написать». Отправьте ему 1 искреннюю фразу — или мысленно сформулируйте её без страха показаться странным.",
        weave_template="Самое трудное оказалось самым простым — сказать вслух то тёплое, что годами откладывалось на потом: ",
    ),
    PresenceChallenge(
        id="unfiltered_lines",
        category="Снятие рамок",
        title="Три честные строки без цензуры",
        action_prompt="Отпустите внутреннего критика на минуту. Не думайте, «красиво» ли это и «правильно» ли — запишите первую живую, чуть нелепую или смелую мысль, которая пришла прямо сейчас.",
        weave_template="Впервые он не стал причёсывать слова под чужой вкус и сказал просто, как дышится сейчас: ",
    ),
    PresenceChallenge(
        id="deep_breath_pause",
        category="Чувства момента",
        title="Пауза между двумя делами",
        action_prompt="Сделайте один медленный глубокий вдох, опустите плечи и разожмите челюсть. Почувствуйте вес своих рук. Что меняется в задаче, если не спешить?",
        weave_template="Когда он замедлил дыхание и перестал бежать впереди самого себя, весь спор внезапно прояснился: ",
    ),
    PresenceChallenge(
        id="tiny_brave_no",
        category="Маленькая смелость",
        title="Освободить 15 минут для себя",
        action_prompt="Выберите одно навязанное «надо», которое можно спокойно отложить сегодня, и подарите эти 15 минут тому, что действительно радует — музыке, прогулке или тишине.",
        weave_template="Вместо того чтобы снова загонять себя в чужой график, герой неожиданно сказал «хватит» и выбрал живой момент: ",
    ),
    PresenceChallenge(
        id="sound_in_silence",
        category="Чувства момента",
        title="Самый тихий звук вокруг",
        action_prompt="Закройте глаза на 20 секунд и найдите самый дальний, самый тихий звук в помещении или на улице. Мир прямо сейчас происходит вокруг вас.",
        weave_template="В самой середине шума он прислушался к едва слышному звуку настоящего — и понял, где прячется правда: ",
    ),
    PresenceChallenge(
        id="gratitude_to_self",
        category="Живой диалог",
        title="Признать один свой тихий шаг",
        action_prompt="Вспомните одну небольшую вещь за последние дни, с которой вы справились честно, даже если никто этого не заметил. Это и есть ваша опора.",
        weave_template="Он вдруг вспомнил, что настоящая сила — не в громких победах, а в том тихом шаге, который он уже сделал: ",
    ),
]


# --- 2. Живой RAG по Энергетическому Полю (`pgvector`) ---


async def query_energy_field_rag(
    db: AsyncSession,
    query_embedding: list[float],
    exclude_chain_id: str | None = None,
    top_k: int = 3,
    branch_threshold_pct: float = 54.0,
) -> dict[str, Any]:
    """Ищет ближайшие смысловые фрагменты в Энергетическом Поле (`pgvector`) и определяет авто-ветвление.

    Возвращает:
      - parent_chain: родительский узел для ветвления (если близость >= branch_threshold_pct)
      - synchronicity_score: процент смысловой близости (0..99)
      - rag_refs: список контекстных фрагментов, унаследованных новой клеткой
    """
    stmt = select(StoryChain).where(StoryChain.summary_embedding.is_not(None))
    if exclude_chain_id:
        stmt = stmt.where(StoryChain.id != exclude_chain_id)

    if is_postgres_url(str(db.bind.url)) and query_embedding:
        stmt = stmt.order_by(StoryChain.summary_embedding.cosine_distance(query_embedding)).limit(
            top_k + 2
        )
        candidates = (await db.execute(stmt)).scalars().all()
    else:
        all_chains = (await db.execute(stmt)).scalars().all()
        candidates = sorted(
            all_chains,
            key=lambda c: cosine_similarity(query_embedding, list(c.summary_embedding or [])),
            reverse=True,
        )[: top_k + 2]

    if not candidates:
        return {
            "parent_chain": None,
            "connected_chain": None,
            "synchronicity_score": 0.0,
            "rag_refs": [],
        }

    # Взвешиваем семантическую близость с учётом силы Энергетического Поля и человеческой подпитки!
    scored: list[tuple[float, float, StoryChain]] = []
    for ch in candidates:
        raw_sim = cosine_similarity(query_embedding, list(ch.summary_embedding or []))
        # Нормализуем в наглядную шкалу 25%..98%
        sim_pct = round(max(20.0, min(98.0, 44.0 + raw_sim * 54.0)), 1)
        energy_weight = 1.0 + min(0.25, (ch.energy_field + ch.human_energy_boost) / 400.0)
        scored.append((sim_pct * energy_weight, sim_pct, ch))

    scored.sort(key=lambda t: t[0], reverse=True)
    rag_refs: list[dict[str, Any]] = []
    for _, sim_pct, ch in scored[:top_k]:
        # Берём самую ёмкую цитату из первого звена родительской связи
        first_link = (
            await db.execute(
                select(ChainLink)
                .where(ChainLink.chain_id == ch.id)
                .order_by(ChainLink.step_index.asc())
                .limit(1)
            )
        ).scalars().first()
        snippet = first_link.content[:130] + "…" if first_link else ch.range_spec
        rag_refs.append(
            {
                "chain_id": ch.id,
                "title": ch.title,
                "similarity_pct": sim_pct,
                "energy_field": round(ch.energy_field + ch.human_energy_boost, 1),
                "snippet": snippet,
            }
        )

    best_sim_pct = scored[0][1]
    best_chain = scored[0][2]
    parent_chain = best_chain if best_sim_pct >= branch_threshold_pct else None

    return {
        "parent_chain": parent_chain,
        "connected_chain": best_chain,
        "synchronicity_score": best_sim_pct,
        "rag_refs": rag_refs,
    }


# --- 3. Умный ИИ-Куратор (Оценка Оригинальности, Логичности и Увлекательности) ---


def evaluate_chain_with_curator(chain: StoryChain) -> dict[str, Any]:
    """Оценивает нейронную связь по 3 критериям и формирует рейтинг ИИ-Куратора."""
    links = sorted(chain.links or [], key=lambda l: l.step_index)
    full_text = " ".join(l.content for l in links)
    words = WORD_RE.findall(full_text.lower())
    unique_ratio = (len(set(words)) / len(words)) if words else 0.5

    # 1. Оригинальность: лексическое богатство + наличие ветвления RAG + нестандартность длины
    rag_bonus = 7.0 if chain.parent_chain_id else 0.0
    originality = min(99.0, round(54.0 + unique_ratio * 34.0 + rag_bonus + min(8.0, len(links) * 1.6), 1))

    # 2. Логичность: Целостность цепи + наличие логических законов + починенные галлюцинации
    laws_count = sum(len(l.logic_laws or []) for l in links)
    repaired_count = sum(1 for l in links if l.is_repaired)
    unrepaired_distortions = sum(
        1 for l in links if l.distortion_type in ("hallucination", "discord") and not l.is_repaired
    )
    logic = min(
        99.0,
        max(
            30.0,
            round(
                (chain.coherence_score or 80.0) * 0.72
                + min(14.0, laws_count * 5.0)
                + repaired_count * 7.0
                + (chain.tasks_completed or 0) * 4.5
                - unrepaired_distortions * 5.0,
                1,
            ),
        ),
    )

    # 3. Увлекательность: динамика вопросов/диалогов + доверие + человеческая подпитка + глубина
    punctuation_energy = full_text.count("?") * 3.0 + full_text.count("—") * 2.0 + full_text.count("«") * 1.5
    trust_total = sum((l.trust_count or 0) for l in links)
    engagement = min(
        99.0,
        round(
            52.0
            + min(18.0, punctuation_energy)
            + min(14.0, len(links) * 3.2)
            + trust_total * 3.5
            + min(12.0, (chain.human_energy_boost or 0.0) * 0.6),
            1,
        ),
    )

    total_score = round(originality * 0.34 + logic * 0.33 + engagement * 0.33, 1)

    if total_score >= 85:
        note = "Куратор: редкая глубина и живой ритм — эта ветвь сильно обогащает Энергетическое Поле."
    elif unrepaired_distortions > 0:
        note = "Куратор: сюжет цепляет, но внутри чувствуется логическая трещина — нужен Навигатор для ремонта."
    elif chain.parent_chain_id:
        note = "Куратор: удачное смысловое ветвление RAG — подхвачен живой контекст родительского узла."
    else:
        note = "Куратор: перспективное зерно мысли; добавьте живой поворот или логическую калибровку."

    chain.curator_originality = originality
    chain.curator_logic = logic
    chain.curator_engagement = engagement
    chain.curator_score = total_score
    chain.curator_note = note

    return {
        "originality": originality,
        "logic": logic,
        "engagement": engagement,
        "curator_score": total_score,
        "curator_note": note,
    }


# --- 4. Созидательные логические мини-игры («Контур Синапса» в духе задач Among Us) ---


def generate_synapse_minigame(chain: StoryChain) -> dict[str, Any]:
    """Генерирует короткую тактильную логическую задачу прямо по контексту и законам текущей цепи."""
    links = sorted(chain.links or [], key=lambda l: l.step_index)
    laws = [law for l in links for law in (l.logic_laws or [])]
    primary_law = laws[0] if laws else "Сохранять честную причинно-следственную связь цепи."
    full_text = " ".join(l.content for l in links)
    words = [w for w in WORD_RE.findall(full_text.lower()) if len(w) >= 5]
    anchor = words[0] if words else "выбор"
    seed = int(
        hashlib.sha256(f"mg|{chain.id}|{len(links)}|{chain.tasks_completed}".encode("utf-8")).hexdigest()[:8],
        16,
    )

    # Чередуем 2 типа логических мини-игр: «Поймай Фальшивую Ноту» и «Калибровка Закона»
    if (seed % 2) == 0:
        # Тип А: найти 1 логическую аномалию (ИИ-галлюцинацию) среди 4 утверждений
        false_idx = seed % 4
        honest_statements = [
            f"Условие «{primary_law}» удерживает смысловой каркас всей цепочки.",
            f"Параллельный ParallelHash не даёт заранее подобрать удобный текст для обхода XOR-роутинга.",
            f"Живой поворот вокруг темы «{anchor}» рождается из честного выбора, а не из обхода цены.",
        ]
        anomaly_statement = (
            f"Закон «{primary_law}» можно тайно отменить без последствий, если написать красиво и убедительно."
        )
        options = list(honest_statements)
        options.insert(false_idx, anomaly_statement)

        return {
            "game_id": f"anomaly-{chain.id[:8]}-{chain.tasks_completed}",
            "mode": "false_note",
            "title": "Контур Синапса: Поймай Фальшивую Ноту",
            "instruction": (
                "Как ремонт реактора в экипаже: среди 4 сигналов цепи спрятана 1 скрытая ИИ-галлюцинация, "
                "ломающая логику связи. Найдите и отключите её, чтобы поднять Целостность (+10%)."
            ),
            "options": [{"index": i, "text": txt} for i, txt in enumerate(options)],
            "correct_index": false_idx,
            "explanation": "Верно! Попытка «тихо отменить закон ради красоты» — классическая галлюцинация ИИ-саботажника.",
        }

    # Тип Б: Калибровка Причины и Следствия (выбрать единственно логичное следствие закона цепи)
    correct_idx = seed % 4
    wrong_options = [
        "Обнулить прошлые звенья и начать совершенно несвязную тему ради эффекта новизны.",
        "Спрятать тайный пароль «я не бот» вместо развития смысла и логики.",
        "Переложить ответственность на случайность, чтобы герою не пришлось принимать решение.",
    ]
    right_option = (
        f"Опереться на правило «{primary_law}» и провести героя через честный шаг, связанный с «{anchor}»."
    )
    options = list(wrong_options)
    options.insert(correct_idx, right_option)

    return {
        "game_id": f"calibrate-{chain.id[:8]}-{chain.tasks_completed}",
        "mode": "calibrate_law",
        "title": "Контур Синапса: Калибровка Причины и Следствия",
        "instruction": (
            "Соедините разорванный контакт логики: выберите единственное продолжение, "
            "которое сохраняет порядочность, закон цепи и усиливает живое поле (+10% Целостности)."
        ),
        "options": [{"index": i, "text": txt} for i, txt in enumerate(options)],
        "correct_index": correct_idx,
        "explanation": "Точно! Контур откалиброван: соблюдение закона и живой выбор укрепляют нейроморфную связь.",
    }


# --- 5. Условия входа в открытые связи (Синаптический ключ) и Интерактивные развилки ---


def generate_entry_challenge(chain: StoryChain) -> dict[str, Any]:
    """Строит детерминированное условие входа в открытую или фоновую связь."""
    cond_type = chain.entry_condition_type or "law_check"
    links = sorted(chain.links or [], key=lambda l: l.step_index)
    laws = [law for l in links for law in (l.logic_laws or [])]
    primary_law = laws[0] if laws else "Сохранять честную логическую связь с предыдущими звеньями."
    range_spec = chain.range_spec or "От замысла → к живому решению"

    seed = int(hashlib.sha256(f"entry|{chain.id}".encode("utf-8")).hexdigest()[:8], 16)

    if cond_type == "resonance_stake":
        return {
            "condition_type": "resonance_stake",
            "label": "Залог: 1 Импульс",
            "question": "Внесите 1 Импульс доверия, чтобы войти в эту связь.",
            "options": [],
            "stake_cost": 1.0,
            "correct_index": None,
        }

    if cond_type == "synapse_key":
        correct_idx = seed % 3
        wrong_options = [
            "Сменить тему на случайный спор, не читая прошлые звенья.",
            "Оставить пустую отписку ради быстрого начисления баллов.",
        ]
        right_option = f"Двигаться внутри вектора: «{range_spec}»."
        options = list(wrong_options)
        options.insert(correct_idx, right_option)
        return {
            "condition_type": "synapse_key",
            "label": "Синаптический ключ",
            "question": "Какой вектор удерживает смысл этой связи?",
            "options": [{"index": i, "text": txt} for i, txt in enumerate(options)],
            "correct_index": correct_idx,
        }

    # law_check (по умолчанию)
    correct_idx = seed % 3
    wrong_options = [
        "Тихо обойти правило через красивую вымышленную лазейку.",
        "Отменить исходное условие, чтобы не усложнять сюжет.",
    ]
    right_option = f"Соблюдать закон цепи: «{primary_law}»."
    options = list(wrong_options)
    options.insert(correct_idx, right_option)
    return {
        "condition_type": "law_check",
        "label": "Ключ закона",
        "question": "Подтвердите, что вы уловили правило этой цепи:",
        "options": [{"index": i, "text": txt} for i, txt in enumerate(options)],
        "correct_index": correct_idx,
    }


def generate_tactical_move_cards(chain: StoryChain, role_id: str) -> list[dict[str, Any]]:
    """3 тактильные карточки-развилки на естественном русском языке без неловких подстановок."""
    links = sorted(chain.links or [], key=lambda l: l.step_index)
    laws = [law for l in links for law in (l.logic_laws or [])]
    primary_law = laws[0] if laws else "честность перед исходным замыслом"

    role_twist_map = {
        "fantasist": "Неожиданный гость или новая деталь резко меняет сцену — теперь отмалчиваться уже не получится, и всем придётся выбрать, что действительно важно.",
        "navigator": "В истории всплывает тихая несостыковка из прошлых шагов. Вместо того чтобы пройти мимо, герой останавливается и возвращает события к настоящей причине.",
        "arbiter": "Наступает момент тихой проверки: за красивыми словами кто-то должен ответить простым действием, которое нельзя подделать.",
        "ideologist": "Частный эпизод неожиданно открывает более крупный принцип: оказывается, здесь проверяется не смелость героя, а честность всей связи.",
    }
    twist_draft = role_twist_map.get(role_id, role_twist_map["fantasist"])

    logic_draft = (
        f"Вернёмся к правилу цепи («{primary_law}»): обойти его красивой отговоркой нельзя. "
        "Значит, единственный настоящий выход — принять цену этого условия и сделать шаг честно."
    )

    human_draft = (
        "Без громких фраз и идеальных выводов: герой на секунду замолкает, признаёт собственное сомнение "
        "и делает маленький живой жест, который сразу чувствуется настоящим."
    )

    return [
        {
            "id": "twist",
            "label": "Поворот",
            "effect": "+Энергия",
            "summary": "Внести живое событие",
            "draft": twist_draft,
        },
        {
            "id": "logic",
            "label": "Закон цепи",
            "effect": "+Целостность",
            "summary": "Удержать логику против подмен",
            "draft": logic_draft,
        },
        {
            "id": "human",
            "label": "Живой отклик",
            "effect": "+Доверие",
            "summary": "Сказать честно и по-настоящему",
            "draft": human_draft,
        },
    ]

