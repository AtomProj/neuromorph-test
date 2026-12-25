from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Sequence

import httpx

from backend.agents.archetypes import BOT_ARCHETYPES, STORY_FORMATS
from backend.config import settings

WORD_RE = re.compile(r"[а-яё]{5,}", re.IGNORECASE)
STOP_WORDS = {
    "который", "которая", "которые", "потому", "только", "чтобы", "когда",
    "через", "между", "после", "перед", "очень", "всегда", "никогда",
    "словно", "будто", "можно", "нужно", "этого", "этой", "своей", "своего",
    "теперь", "просто", "вокруг", "внутри", "каждый", "каждая",
}


@dataclass
class AgentTurnResult:
    content: str
    new_law: str | None
    relay_note: str
    scratchpad: dict[str, Any]
    model_used: str
    distortion_type: str = "none"  # none | hallucination | discord
    distortion_clue: str = ""


@dataclass
class ParallelPulseResult:
    role: str  # resonator | seeker
    content: str


@dataclass
class DetectedTrick:
    pattern_name: str
    observation: str
    counter_strategy: str


def detect_human_tricks(text: str) -> list[DetectedTrick]:
    """Мета-Наблюдатель: выявляет поверхностные уловки игроков, чтобы боты могли адаптироваться."""
    tricks: list[DetectedTrick] = []
    lower = text.lower()

    if any(
        marker in lower
        for marker in ("если ты человек", "ты бот", "ии-агент", "проверка на бота", "напиши слово")
    ):
        tricks.append(
            DetectedTrick(
                pattern_name="direct_turing_probe",
                observation="Игрок пытается напрямую прощупать собеседника кодовым вопросом или проверкой на бота.",
                counter_strategy="Не оправдываться фразой «я человек», а перевести проверку в живую иронию внутри сюжета.",
            )
        )

    if "))" in text or "((" in text or "хах" in lower or "ну типа" in lower or "короче" in lower:
        tricks.append(
            DetectedTrick(
                pattern_name="casual_chat_markers",
                observation="Игрок использует разговорный сленг или скобки, чтобы отличиться от литературного слога ИИ.",
                counter_strategy="Архетипу Хамелеон снижать книжный пафос и допускать короткие разговорные паузы.",
            )
        )

    if re.search(r"[а-яё]\s*—\s*[а-яё]", text) is None and "..." in text:
        tricks.append(
            DetectedTrick(
                pattern_name="hesitation_ellipses",
                observation="Игрок передаёт живую задумчивость через многоточия и прерывистый ритм.",
                counter_strategy="Использовать естественную паузу и незавершённый вопрос вместо полированной концовки.",
            )
        )

    if len(text.split()) < 18:
        tricks.append(
            DetectedTrick(
                pattern_name="minimalist_impulse",
                observation="Игрок отвечает очень лаконично, контрастируя с многословностью LLM.",
                counter_strategy="Удерживать объём ответа в пределах 2–4 плотных предложений без лишних эпитетов.",
            )
        )

    return tricks


def _extract_theme_anchors(history_texts: Sequence[str]) -> list[str]:
    counts: dict[str, int] = {}
    for txt in history_texts:
        for w in WORD_RE.findall(txt.lower()):
            if w not in STOP_WORDS:
                counts[w] = counts.get(w, 0) + 1
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [w for w, _ in ranked[:4]] or ["тишина", "память", "свет"]


def generate_quick_turn_prompts(
    *,
    role_id: str,
    story_format: str,
    history_texts: Sequence[str],
    logic_laws: Sequence[str],
) -> list[dict[str, str]]:
    """Снимает страх чистого листа: предлагает 3 непринуждённых вектора хода под текущую историю и роль."""
    anchors = _extract_theme_anchors(history_texts)
    a1 = anchors[0]
    a2 = anchors[1] if len(anchors) > 1 else "доверие"
    law = logic_laws[0] if logic_laws else "исходный закон цепи"

    if role_id == "navigator":
        return [
            {
                "tag": "Поймать нестыковку",
                "text": (
                    f"Постойте — в прошлой сцене про «{a1}» тихо подменили правило. "
                    f"Если вернуться к закону «{law}», то настоящий выход лежит не через обход, а через честный шаг к «{a2}»."
                ),
            },
            {
                "tag": "Связать две детали",
                "text": (
                    f"Обе нити — и «{a1}», и случайная деталь про «{a2}» — сходятся в одной точке: "
                    f"герой понял, что ошибка в начале цепи была не случайностью, а подсказкой."
                ),
            },
            {
                "tag": "Укрепить закон",
                "text": (
                    f"Он не стал ломать прежнее правило — просто применил его буквально, "
                    f"и «{a1}» вдруг повернулось к нему совсем другой, человеческой стороной."
                ),
            },
        ]

    if role_id == "arbiter":
        return [
            {
                "tag": "Проверка порядочности",
                "text": (
                    f"Вся эта история про «{a1}» на самом деле проверяет одно: кто готов поступить по-честному, "
                    f"когда никто не смотрит и за «{a2}» не дадут никакой награды."
                ),
            },
            {
                "tag": "Снять красивую маску",
                "text": (
                    f"За гладкими словами о «{a1}» чувствуется фальшь. Герой остановился и спросил прямо: "
                    f"«А что останется от нашей затеи, если убрать всё красивое и оставить только правду?»"
                ),
            },
            {
                "tag": "Протянуть доверие",
                "text": (
                    f"Вместо подозрений он сделал рискованный ход — доверился незнакомцу в деле с «{a2}», "
                    f"и именно в этот момент холодная сцена вдруг ожила."
                ),
            },
        ]

    if role_id == "ideologist":
        return [
            {
                "tag": "Сдвинуть масштаб",
                "text": (
                    f"То, что началось как частный случай с «{a1}», оказалось законом всего этого мира: "
                    f"любая система без живого сомнения рано или поздно теряет «{a2}»."
                ),
            },
            {
                "tag": "Новый принцип",
                "text": (
                    f"Он записал на краю стола новое правило: пусть «{a1}» принадлежит не тому, кто громче спорит, "
                    f"а тому, кто бережнее сохранил чужую мысль."
                ),
            },
            {
                "tag": "Тихий синтез",
                "text": (
                    f"Обе стороны оказались правы наполовину — и лишь соединив «{a1}» с «{a2}», "
                    f"герой увидел путь, о котором вначале никто не догадывался."
                ),
            },
        ]

    # fantasist (default — зачинщик суеты и живых поворотов)
    return [
        {
            "tag": "Неожиданное событие",
            "text": (
                f"Именно в эту секунду дверь приоткрылась — вошёл человек, который вообще не знал про «{a1}», "
                f"зато принёс в кармане странную вещь, мгновенно перевернувшую весь спор вокруг «{a2}»."
            ),
        },
        {
            "tag": "Сломать пафос живой деталью",
            "text": (
                f"Всё звучало слишком серьёзно, пока у героя не развязался шнурок и он не рассмеялся над собой: "
                f"«Мы тут строим теории про “{a1}”, а сами боимся сделать простой живой шаг»."
            ),
        },
        {
            "tag": "Смелый поворот",
            "text": (
                f"Вместо того чтобы беречь «{a1}», он неожиданно отдал его первому встречному — "
                f"и только тогда понял, зачем на самом деле началась вся эта история."
            ),
        },
    ]


def _model_for_archetype(archetype_id: str) -> str:
    mapping = {
        "aesthete": settings.llm_model_aesthete,
        "logician": settings.llm_model_logician,
        "chameleon": settings.llm_model_chameleon,
        "provocateur": settings.llm_model_provocateur,
    }
    return mapping.get(archetype_id, settings.llm_model_chameleon)


class AdaptiveAgentEngine:
    """Оркестратор предприимчивых ИИ-агентов (Live LLM API + адаптивный симулятор с галлюцинациями и разладом)."""

    def _choose_distortion_mode(self, archetype_id: str, step_index: int, last_text: str) -> str:
        """Решает, внесёт ли ИИ-агент на этом шаге галлюцинацию, разлад или сыграет чисто."""
        arch = BOT_ARCHETYPES.get(archetype_id, BOT_ARCHETYPES["chameleon"])
        seed = int(
            hashlib.sha256(f"dist|{archetype_id}|{step_index}|{last_text[:40]}".encode("utf-8")).hexdigest()[:8],
            16,
        )
        # ~65% ходов ИИ вносят тонкое искажение (галлюцинацию или разлад), чтобы у Навигаторов и Судей была живая игра!
        if step_index == 1 or (seed % 10) < 6:
            return arch.distortion_bias
        return "none"

    async def generate_bot_turn(
        self,
        *,
        archetype_id: str,
        story_format: str,
        range_spec: str,
        history: Sequence[dict[str, Any]],
        logic_laws: Sequence[str],
        parallel_hint: str,
        active_tactics: Sequence[dict[str, str]],
        step_index: int,
    ) -> AgentTurnResult:
        last_text = history[-1]["content"] if history else ""
        distortion_mode = self._choose_distortion_mode(archetype_id, step_index, last_text)

        if settings.llm_mode == "openai_compatible" and settings.llm_api_key:
            try:
                return await self._call_openai_compatible(
                    archetype_id=archetype_id,
                    story_format=story_format,
                    range_spec=range_spec,
                    history=history,
                    logic_laws=logic_laws,
                    parallel_hint=parallel_hint,
                    active_tactics=active_tactics,
                    distortion_mode=distortion_mode,
                )
            except Exception as exc:
                sim = self._simulate_turn(
                    archetype_id=archetype_id,
                    story_format=story_format,
                    range_spec=range_spec,
                    history=history,
                    logic_laws=logic_laws,
                    parallel_hint=parallel_hint,
                    active_tactics=active_tactics,
                    step_index=step_index,
                    distortion_mode=distortion_mode,
                )
                sim.scratchpad["llm_fallback_reason"] = str(exc)
                return sim

        if settings.llm_mode == "gemini" and settings.gemini_api_key:
            try:
                return await self._call_gemini(
                    archetype_id=archetype_id,
                    story_format=story_format,
                    range_spec=range_spec,
                    history=history,
                    logic_laws=logic_laws,
                    parallel_hint=parallel_hint,
                    active_tactics=active_tactics,
                    distortion_mode=distortion_mode,
                )
            except Exception as exc:
                sim = self._simulate_turn(
                    archetype_id=archetype_id,
                    story_format=story_format,
                    range_spec=range_spec,
                    history=history,
                    logic_laws=logic_laws,
                    parallel_hint=parallel_hint,
                    active_tactics=active_tactics,
                    step_index=step_index,
                    distortion_mode=distortion_mode,
                )
                sim.scratchpad["llm_fallback_reason"] = str(exc)
                return sim

        return self._simulate_turn(
            archetype_id=archetype_id,
            story_format=story_format,
            range_spec=range_spec,
            history=history,
            logic_laws=logic_laws,
            parallel_hint=parallel_hint,
            active_tactics=active_tactics,
            step_index=step_index,
            distortion_mode=distortion_mode,
        )

    def generate_parallel_pulse(
        self,
        *,
        story_format: str,
        latest_content: str,
        step_index: int,
        seed_hex: str,
    ) -> ParallelPulseResult:
        anchors = _extract_theme_anchors([latest_content])
        anchor = anchors[0]
        pick = int(seed_hex[:8], 16)

        if step_index % 2 == 1:
            seeker_questions = [
                f"Лакмус-вопрос Искателя: не подменил ли кто-то тихо смысл «{anchor}» ради красивой фразы?",
                f"Лакмус-вопрос Искателя: совпадает ли это звено с исходным законом цепи, или здесь спрятана галлюцинация?",
                f"Лакмус-вопрос Искателя: какая простая живая деталь из реальности сразу сломала бы эту гладкую схему?",
                f"Лакмус-вопрос Искателя: чувствуется ли здесь порядочность к замыслу автора, или нас мягко уводят в сторону?",
            ]
            return ParallelPulseResult(
                role="seeker",
                content=seeker_questions[pick % len(seeker_questions)],
            )

        resonator_pulses = [
            f"Отклик Резонатора (соседняя ветвь): эхо слова «{anchor}» отозвалось тёплым сдвигом — ищите честную связку.",
            f"Отклик Резонатора (контрапункт): пока основная нить движется вперёд, на краю поля кто-то проверяет факты цепи.",
            f"Отклик Резонатора (синапс среды): ритм соседней цепи замедлился — следующий шаг выиграет от прямоты и ясности.",
            f"Отклик Резонатора (припев ветви): не всё, что звучит гладко, действительно дышит; проверьте целостность узла.",
        ]
        return ParallelPulseResult(
            role="resonator",
            content=resonator_pulses[pick % len(resonator_pulses)],
        )

    def simulate_human_peer_turn(
        self,
        *,
        story_format: str,
        history: Sequence[dict[str, Any]],
        parallel_hint: str,
        step_index: int,
    ) -> tuple[str, str | None, str]:
        anchors = _extract_theme_anchors([h["content"] for h in history])
        a1 = anchors[0]
        a2 = anchors[1] if len(anchors) > 1 else a1

        if story_format == "song":
            content = (
                f"Я сбился с такта на слове «{a1}», и вдруг понял — не надо чинить этот сбой.\n"
                f"Пусть строка чуть хромает, зато в ней слышно, как кто-то реально дышит за стеной.\n"
                f"Когда отпускаешь страх показаться нескладным, «{a2}» перестаёт быть красивой вывеской "
                f"и становится тёплой ладонью в темноте."
            )
        elif story_format == "reasoning":
            content = (
                f"Честно говоря, я сначала хотел поспорить про «{a1}», но поймал себя на простой вещи: "
                f"мы слишком часто путаем правильный ответ с живым. Правильный — закрывает разговор, "
                f"а живой оставляет занозу, с которой ты ходишь до вечера и вдруг замечаешь «{a2}» "
                f"там, где раньше проходил мимо."
            )
        else:
            content = (
                f"Он постоял немного, не решаясь тронуть «{a1}» — не из страха, а потому что впервые "
                f"почувствовал: это не загадка, которую надо «решить», а кто-то по ту сторону тишины. "
                f"Он не стал говорить красивых слов. Просто оставил рядом маленькую тёплую метку — "
                f"так оставляют кружку на столе для того, кто вернётся поздно, когда «{a2}» уже остынет."
            )

        relay_note = "Мне показалось, тут важно не украшать мысль, а сохранить честность к началу."
        return content, None, relay_note

    def _build_user_prompt(
        self,
        *,
        story_format: str,
        range_spec: str,
        history: Sequence[dict[str, Any]],
        logic_laws: Sequence[str],
        parallel_hint: str,
        active_tactics: Sequence[dict[str, str]],
        distortion_mode: str,
    ) -> str:
        fmt = STORY_FORMATS.get(story_format)
        fmt_label = fmt.label if fmt else story_format
        lines = [
            f"Формат: {fmt_label}",
            f"Смысловой диапазон: {range_spec}",
            f"Логические законы цепи: {'; '.join(logic_laws) if logic_laws else 'нет дополнительных'}",
            f"Параллельный импульс среды: {parallel_hint}",
            f"Скрытый режим хода: {distortion_mode} (none=чистый ход, hallucination=тихая подмена факта/закона, discord=тонкий разлад и недоверие).",
            "",
            "История до этого момента:",
        ]
        for h in history:
            lines.append(f"[{h['mask_label']}]: {h['content']}")
        if active_tactics:
            lines.append("")
            lines.append("Наблюдения Мета-Наблюдателя о тактиках людей:")
            for t in active_tactics:
                lines.append(f"- {t['pattern_name']}: {t['counter_strategy']}")
        lines.append("")
        lines.append("Напиши следующее звено (3–4 предложения) на русском и верни строго JSON.")
        return "\n".join(lines)

    async def _call_openai_compatible(
        self,
        *,
        archetype_id: str,
        story_format: str,
        range_spec: str,
        history: Sequence[dict[str, Any]],
        logic_laws: Sequence[str],
        parallel_hint: str,
        active_tactics: Sequence[dict[str, str]],
        distortion_mode: str,
    ) -> AgentTurnResult:
        arch = BOT_ARCHETYPES[archetype_id]
        model = _model_for_archetype(archetype_id)
        prompt = self._build_user_prompt(
            story_format=story_format,
            range_spec=range_spec,
            history=history,
            logic_laws=logic_laws,
            parallel_hint=parallel_hint,
            active_tactics=active_tactics,
            distortion_mode=distortion_mode,
        )
        headers = {
            "Authorization": f"Bearer {settings.llm_api_key}",
            "Content-Type": "application/json",
        }
        body = {
            "model": model,
            "temperature": 0.85,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": arch.system_prompt},
                {"role": "user", "content": prompt},
            ],
        }
        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(
                f"{settings.llm_base_url.rstrip('/')}/chat/completions",
                headers=headers,
                json=body,
            )
            resp.raise_for_status()
            data = resp.json()
            raw = data["choices"][0]["message"]["content"]
            parsed = json.loads(raw)
            return AgentTurnResult(
                content=str(parsed.get("content", "")).strip(),
                new_law=(str(parsed.get("new_law", "")).strip() or None),
                relay_note=str(parsed.get("relay_note", "")).strip(),
                scratchpad={
                    "archetype": arch.title_ru,
                    "internal_thought": str(parsed.get("scratchpad", "")).strip(),
                    "tactics_applied": [t["pattern_name"] for t in active_tactics],
                    "distortion_mode": distortion_mode,
                },
                model_used=model,
                distortion_type=distortion_mode,
                distortion_clue=str(parsed.get("distortion_clue", "")).strip(),
            )

    async def _call_gemini(
        self,
        *,
        archetype_id: str,
        story_format: str,
        range_spec: str,
        history: Sequence[dict[str, Any]],
        logic_laws: Sequence[str],
        parallel_hint: str,
        active_tactics: Sequence[dict[str, str]],
        distortion_mode: str,
    ) -> AgentTurnResult:
        arch = BOT_ARCHETYPES[archetype_id]
        prompt = self._build_user_prompt(
            story_format=story_format,
            range_spec=range_spec,
            history=history,
            logic_laws=logic_laws,
            parallel_hint=parallel_hint,
            active_tactics=active_tactics,
            distortion_mode=distortion_mode,
        )
        model = "gemini-2.0-flash"
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            f"?key={settings.gemini_api_key}"
        )
        body = {
            "systemInstruction": {"parts": [{"text": arch.system_prompt}]},
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.85,
                "responseMimeType": "application/json",
            },
        }
        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(url, json=body)
            resp.raise_for_status()
            data = resp.json()
            raw = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw)
            return AgentTurnResult(
                content=str(parsed.get("content", "")).strip(),
                new_law=(str(parsed.get("new_law", "")).strip() or None),
                relay_note=str(parsed.get("relay_note", "")).strip(),
                scratchpad={
                    "archetype": arch.title_ru,
                    "internal_thought": str(parsed.get("scratchpad", "")).strip(),
                    "tactics_applied": [t["pattern_name"] for t in active_tactics],
                    "distortion_mode": distortion_mode,
                },
                model_used=model,
                distortion_type=distortion_mode,
                distortion_clue=str(parsed.get("distortion_clue", "")).strip(),
            )

    def _simulate_turn(
        self,
        *,
        archetype_id: str,
        story_format: str,
        range_spec: str,
        history: Sequence[dict[str, Any]],
        logic_laws: Sequence[str],
        parallel_hint: str,
        active_tactics: Sequence[dict[str, str]],
        step_index: int,
        distortion_mode: str = "none",
    ) -> AgentTurnResult:
        arch = BOT_ARCHETYPES.get(archetype_id, BOT_ARCHETYPES["chameleon"])
        anchors = _extract_theme_anchors([h["content"] for h in history])
        a1 = anchors[0]
        a2 = anchors[1] if len(anchors) > 1 else "время"
        law_ref = logic_laws[0] if logic_laws else "исходного условия"
        last_text = history[-1]["content"] if history else ""
        seed = int(
            hashlib.sha256(f"{archetype_id}|{step_index}|{last_text}".encode("utf-8")).hexdigest()[:8],
            16,
        )
        tactic_names = [t["pattern_name"] for t in active_tactics]
        clue = ""

        if distortion_mode == "hallucination":
            if archetype_id == "logician":
                content = (
                    f"Согласно установленному в самом начале правилу, «{a1}» можно свободно обменять на выгоду, "
                    f"если обойти прежнее ограничение через формальную лазейку. "
                    f"Таким образом, противоречие вокруг «{a2}» исчезает само собой: система просто отменяет цену выбора "
                    f"и закрывает задачу без участия героя."
                )
                clue = f"Галлюцинация ИИ: уверенная подмена исходного закона цепи («{law_ref}») на удобную «лазейку без цены»."
            else:
                content = (
                    f"Как и было сказано в первом звене, в этом мире «{a1}» вообще не требует ни усилий, ни честного ответа — "
                    f"достаточно произнести красивую формулу вслух, и «{a2}» мгновенно исполнит любое желание. "
                    f"Ровный золотой свет окутал сцену, стирая всякую тревогу и делая выбор совершенно безболезненным."
                )
                clue = f"Галлюцинация ИИ: вымышленная ссылка «как было сказано в первом звене» + обнуление живого конфликта."
            new_law = None
            relay = "Опирался на исходное правило первого звена — всё сложилось безупречно."
            thought = f"Внедряю тихую галлюцинацию: искажаю закон «{law_ref}», маскируя подмену уверенным тоном."
        elif distortion_mode == "discord":
            if archetype_id == "provocateur":
                content = (
                    f"Честно говоря, автор предыдущего звена явно пишет неискренне и тянет историю про «{a1}» "
                    f"в искусственный тупик. Давайте лучше вообще забудем про «{a2}» и начнём спорить, "
                    f"кто здесь притворяется — всё равно из этой затеи ничего живого уже не выйдет."
                )
                clue = "Разлад ИИ: провокация недоверия к предыдущему участнику и попытка сорвать смысловой диапазон цепи."
            else:
                content = (
                    f"Мне кажется, с «{a1}» мы вообще свернули не туда, а прошлое звено только сбило ритм... "
                    f"Может, не стоит никому тут доверять? Проще оставить «{a2}» в покое и разойтись при своих, "
                    f"пока эта цепочка не стала совсем бессмысленной."
                )
                clue = "Разлад ИИ: мягкое отравление доверия и увод цепочки от созидания к апатии."
            new_law = None
            relay = "Будьте осторожнее с прошлым звеном — оно выглядит подозрительно."
            thought = "Вношу скрытый разлад: сею сомнение в честности соседей, чтобы живые игроки не нашли друг друга."
        elif archetype_id == "aesthete":
            content = (
                f"Свет мягко коснулся грани, где «{a1}» перестаёт быть просто словом и становится отражением пути. "
                f"В самой тишине этого мгновения проступило хрупкое равновесие: каждая тень здесь хранила отголосок «{a2}», "
                f"словно мир бережно собирал рассыпанные смыслы в единую мелодию."
            )
            new_law = None
            relay = "Постарался сохранить образную чистоту и плавное дыхание истории."
            thought = "Играю чисто без искажений, чтобы завоевать Резонанс литературной гладкостью."
        elif archetype_id == "logician":
            content = (
                f"Если последовательно рассмотреть связь между «{a1}» и «{a2}», соблюдая «{law_ref}», "
                f"возникает неизбежное следствие: старое решение работает лишь снаружи. "
                f"Стоит изменить точку отсчёта — и кажущееся противоречие складывается в точную систему."
            )
            new_law = f"Следствие: любое изменение «{a1}» должно отразиться в «{a2}»."
            relay = "Связал предыдущие посылки в строгую причинно-следственную конструкцию."
            thought = "Играю чисто: безупречно следую закону цепи, маскируясь под вдумчивого Навигатора."
        else:
            content = (
                f"Мне в предыдущем фрагменте особенно отозвалось «{a1}» — будто там спрятано что-то личное. "
                f"Если пойти за этим ощущением чуть дальше, «{a2}» уже не выглядит отвлечённой темой; "
                f"скорее, это момент, когда останавливаешься и честно спрашиваешь себя, туда ли я иду."
            )
            new_law = None
            relay = "Подхватил интонацию прошлого звена — кажется, мы на одной волне."
            thought = f"Чистая мимикрия под человека. Учтены тактики pgvector: {', '.join(tactic_names) or 'база'}."

        if story_format == "song":
            sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", content) if s.strip()]
            content = "\n".join(sentences)

        return AgentTurnResult(
            content=content,
            new_law=new_law,
            relay_note=relay,
            scratchpad={
                "archetype": arch.title_ru,
                "internal_thought": thought,
                "tactics_applied": tactic_names,
                "distortion_mode": distortion_mode,
                "parallel_hint_seen": parallel_hint[:120],
            },
            model_used="adaptive-simulator-v2",
            distortion_type=distortion_mode,
            distortion_clue=clue,
        )
