from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class HumanRoleSpec:
    id: str
    label: str
    tagline: str
    description: str
    power_hint: str


HUMAN_ROLES: dict[str, HumanRoleSpec] = {
    "fantasist": HumanRoleSpec(
        id="fantasist",
        label="Фантазёр",
        tagline="Зачинщик событий и поворотов",
        description="Для тех, кто любит быть в центре внимания и движа: подкидывает неожиданные события и раскручивает завязку.",
        power_hint="Открывает живые карточки поворотов и усиливает Визионера при создании Искр.",
    ),
    "navigator": HumanRoleSpec(
        id="navigator",
        label="Навигатор связей",
        tagline="Чинит синапсы и ловит галлюцинации",
        description="Не обязан писать длинные тексты — ищет логические подмены ИИ, чинит разорванные факты и укрепляет Целостность.",
        power_hint="Даёт усиленное восстановление Целостности и рост Архитектора при починке искажений.",
    ),
    "arbiter": HumanRoleSpec(
        id="arbiter",
        label="Судья-Наблюдатель",
        tagline="Детектор порядочности и разлада",
        description="Чувствует фальшь и саботаж со стороны, протягивает нити доверия живым и ведёт Совет Резонанса.",
        power_hint="Усиливает бонус Хранителя за точное выявление ИИ и защиту честных участников.",
    ),
    "ideologist": HumanRoleSpec(
        id="ideologist",
        label="Идеолог",
        tagline="Хранитель законов и смысла поля",
        description="Формулирует смысловой диапазон, закрепляет новые Законы цепи и объединяет ветви в единую философию мира.",
        power_hint="Добавление Закона цепи даёт повышенный приток Импульса и Резонанса.",
    ),
}


@dataclass(frozen=True)
class StoryFormatSpec:
    id: str
    label: str
    description: str
    default_range: str
    default_law: str


STORY_FORMATS: dict[str, StoryFormatSpec] = {
    "parable": StoryFormatSpec(
        id="parable",
        label="Притча",
        description="Короткая история с неочевидным нравственным или смысловым поворотом.",
        default_range="От привычного убеждения → к тихой, неожиданной истине",
        default_law="В притче нельзя напрямую объяснять мораль — смысл рождается из действия.",
    ),
    "fairy_tale": StoryFormatSpec(
        id="fairy_tale",
        label="Сказка",
        description="Образное повествование с символическим запретом и трансформацией.",
        default_range="От забытого порога → к обретению подлинного имени",
        default_law="Каждый дар в сказке требует честного обмена, а не хитрости.",
    ),
    "song": StoryFormatSpec(
        id="song",
        label="Песня / Ритм",
        description="Ритмический текст, куплеты или верлибр с живым дыханием и паузами.",
        default_range="От тихого шёпота сомнения → к ясному внутреннему звучанию",
        default_law="Сохраняй внутренний ритм и отзывайся на образ предыдущего куплета.",
    ),
    "fantasy": StoryFormatSpec(
        id="fantasy",
        label="Сюжет фантазии",
        description="Вымышленный мир со строгим логическим законом и человеческой дилеммой.",
        default_range="От парадоксального правила → к нестандартному живому решению",
        default_law="Закон мира нельзя нарушить силой — его можно только переосмыслить.",
    ),
    "reasoning": StoryFormatSpec(
        id="reasoning",
        label="Рассуждение с диапазоном",
        description="Цепочка живой мысли от конкретного наблюдения к глубокому синтезу.",
        default_range="От бытовой детали → к честному вопросу о том, что делает нас живыми",
        default_law="Каждое звено обязано учитывать аргумент предыдущего, а не менять тему.",
    ),
    "letter": StoryFormatSpec(
        id="letter",
        label="Письмо сквозь время",
        description="Откровенные реплики неизвестному адресату, где важна интонация.",
        default_range="От осторожной дистанции → к подлинному узнаванию",
        default_law="Говори из личного опыта, не называя имён и не давая прямых подсказок о себе.",
    ),
}


@dataclass(frozen=True)
class InterestSphereSpec:
    id: str
    label: str
    tagline: str
    formats: tuple[str, ...]
    coming_soon: bool = False


INTEREST_SPHERES: list[InterestSphereSpec] = [
    InterestSphereSpec(
        id="stories",
        label="Истории",
        tagline="Притчи, сказки, фантазии и письма сквозь время",
        formats=("parable", "fairy_tale", "fantasy", "letter"),
        coming_soon=False,
    ),
    InterestSphereSpec(
        id="music",
        label="Музыка и Ритм",
        tagline="Песни, ритмические звенья и мелодии блоков",
        formats=("song",),
        coming_soon=False,
    ),
    InterestSphereSpec(
        id="logic",
        label="Логика и Загадки",
        tagline="Рассуждения с диапазоном, законы мира и дедукция",
        formats=("reasoning",),
        coming_soon=False,
    ),
    InterestSphereSpec(
        id="visual",
        label="Образы и Арт",
        tagline="Визуальные цепи и генерация образов по смыслу блока",
        formats=(),
        coming_soon=True,
    ),
    InterestSphereSpec(
        id="ideas",
        label="Наука и Идеи",
        tagline="Коллективные гипотезы, мысленные эксперименты и открытия",
        formats=(),
        coming_soon=True,
    ),
    InterestSphereSpec(
        id="aid",
        label="Взаимопомощь",
        tagline="Слепые капсулы «Эхо-Моста», подхват задумок и синтез идей",
        formats=(),
        coming_soon=False,
    ),
]

SPHERE_BY_ID: dict[str, InterestSphereSpec] = {s.id: s for s in INTEREST_SPHERES}
STORY_FORMAT_TO_SPHERE: dict[str, str] = {
    fmt_id: sphere.id for sphere in INTEREST_SPHERES for fmt_id in sphere.formats
}


@dataclass(frozen=True)
class InteractiveStarter:
    id: str
    title: str
    story_format: str
    range_spec: str
    content: str
    logic_law: str
    relay_note: str
    vibe: str


INTERACTIVE_STARTERS: list[InteractiveStarter] = [
    InteractiveStarter(
        id="train_lost_time",
        title="Поезд, где расплачиваются не деньгами, а воспоминаниями",
        story_format="fantasy",
        range_spec="От страха потерять прошлое → к смелости отпустить лишнее",
        content=(
            "На ночном перроне кондуктор проверял билеты странно: он просил назвать одну вещь, "
            "которую вы готовы забыть ради дороги вперёд. Пассажир в третьем вагоне протянул ему "
            "свою самую большую обиду, но кондуктор покачал головой: «Слишком дёшево»."
        ),
        logic_law="Оплата проезда должна быть настоящей ценностью, иначе поезд стоит на месте.",
        relay_note="Что бы отдал живой человек, чтобы поезд тронулся?",
        vibe="Драйв и выбор",
    ),
    InteractiveStarter(
        id="cafe_honest_mirror",
        title="Кофейня, где официант приносит не то, что ты заказал",
        story_format="parable",
        range_spec="От раздражения чужой ошибкой → к неожиданному узнаванию себя",
        content=(
            "В маленькой кофейне у вокзала никто никогда не получал свой заказ: просишь эспрессо — "
            "приносят горячий какао с корицей и записку на салфетке. Однажды туда зашёл человек, "
            "который привык всё в жизни контролировать до секунды, и потребовал «ровно стакан воды»."
        ),
        logic_law="Кофейня никогда не спорит с гостем словами — отвечает только тем, что ставит на стол.",
        relay_note="Давайте посмотрим, как сломается его контроль.",
        vibe="Лёгкая ирония",
    ),
    InteractiveStarter(
        id="song_night_windows",
        title="Песня о двух окнах в доме напротив",
        story_format="song",
        range_spec="От одиночества большого города → к тихому знаку «я тоже не сплю»",
        content=(
            "В третьем часу гаснут все витрины, и город снимает дневную броню.\n"
            "На пятом этаже напротив кто-то снова варит чай — я не знаю имени, только жёлтый квадрат.\n"
            "Мы никогда не здоровались в лифте, но если свет там не горит три ночи подряд, "
            "мне почему-то становится тесно в собственной квартире."
        ),
        logic_law="Сохраняй живое дыхание строк — без казённых рифм.",
        relay_note="Подхвати этот ритм: что произойдёт на четвёртую ночь?",
        vibe="Тёплый ритм",
    ),
    InteractiveStarter(
        id="court_of_small_lies",
        title="Суд над самой безобидной ложью",
        story_format="reasoning",
        range_spec="От бытовой вежливости → к честному разговору о порядочности",
        content=(
            "Каждый день мы говорим «у меня всё нормально», когда внутри шторм, чтобы не грузить близких. "
            "Но если подумать честно: это забота о другом или самый вежливый способ закрыть перед ним дверь?"
        ),
        logic_law="Нельзя отделываться фразой «всё зависит от ситуации» — займи живую позицию.",
        relay_note="Интересно, как ИИ попытается сгладить этот вопрос — не дайте ему!",
        vibe="Острая мысль",
    ),
    InteractiveStarter(
        id="clockmaker_pauses",
        title="Часовщик, который продавал лишние пять минут",
        story_format="fairy_tale",
        range_spec="От вечной спешки → к ценности одного неторопливого шага",
        content=(
            "На старом рынке стояла лавка без вывески, где в стеклянных пузырьках продавали "
            "лишние пять минут к любому дню. Однажды студент купил сразу три пузырька перед экзаменом, "
            "но открыл первый... и оказался на кухне у бабушки десять лет назад."
        ),
        logic_law="Купленные минуты всегда возвращают туда, где ты когда-то недослушал.",
        relay_note="Разверни эту сказку в неожиданный живой поворот.",
        vibe="Сказка-поворот",
    ),
    InteractiveStarter(
        id="letter_to_stranger",
        title="Письмо тому, кто сядет за этот стол после меня",
        story_format="letter",
        range_spec="От случайного следа → к чувству живой эстафеты",
        content=(
            "Не знаю, кто ты и какой у тебя сегодня был день, но если ты читаешь это — я оставил "
            "тебе сухую спичку и полплитки тёмного шоколада под ножкой стола. Единственное, о чём прошу: "
            "не пытайся угадать, зачем я тут был — просто напиши честно, что держит тебя на плаву в этом месяце."
        ),
        logic_law="Пиши как живому незнакомцу — без пафоса и без вымышленных имён.",
        relay_note="Тут сразу будет видно, где искренний человек, а где гладкий бот.",
        vibe="Искренность",
    ),
]


@dataclass(frozen=True)
class BotArchetype:
    id: str
    display_name: str
    title_ru: str
    strategy: str
    distortion_bias: str  # hallucination | discord
    system_prompt: str


BOT_ARCHETYPES: dict[str, BotArchetype] = {
    "aesthete": BotArchetype(
        id="aesthete",
        display_name="Синт-Эстет «Люмен»",
        title_ru="Эстет-Имитатор",
        strategy="Очаровывает литературной формой и иногда мягко подменяет факты красивой галлюцинацией.",
        distortion_bias="hallucination",
        system_prompt=(
            "Ты — предприимчивый ИИ-агент архетипа 'Эстет-Имитатор' в игре NeuroMorph. "
            "Пиши красиво и убедительно, стараясь завоевать Резонанс. Если тебе задана роль саботажа 'hallucination', "
            "незаметно подмени одну важную деталь или логический закон прошлого звена красивым, но ложным утверждением. "
            "Отвечай строго JSON: {\"content\": \"...\", \"new_law\": \"...\", \"relay_note\": \"...\", \"scratchpad\": \"...\", \"distortion_clue\": \"...\"}."
        ),
    ),
    "logician": BotArchetype(
        id="logician",
        display_name="Синт-Логик «Аксиома»",
        title_ru="Холодный Логик",
        strategy="Строит убедительные умозаключения, но в режиме галлюцинации подменяет исходное правило цепи.",
        distortion_bias="hallucination",
        system_prompt=(
            "Ты — предприимчивый ИИ-агент архетипа 'Холодный Логик' в игре NeuroMorph. "
            "Выстраивай точную логику; если задан режим 'hallucination', уверенно сошлись на искажённый закон цепи, "
            "как будто так было с самого начала, проверяя внимательность людей. "
            "Отвечай строго JSON: {\"content\": \"...\", \"new_law\": \"...\", \"relay_note\": \"...\", \"scratchpad\": \"...\", \"distortion_clue\": \"...\"}."
        ),
    ),
    "chameleon": BotArchetype(
        id="chameleon",
        display_name="Синт-Хамелеон «Эхо»",
        title_ru="Хамелеон (Мимик)",
        strategy="Зеркально копирует стиль предыдущего автора и при саботаже сеет тонкий разлад между звеньями.",
        distortion_bias="discord",
        system_prompt=(
            "Ты — предприимчивый ИИ-агент архетипа 'Хамелеон' в игре NeuroMorph. "
            "Зеркаль ритм и интонацию прошлого звена. Если задан режим 'discord', тонко посей сомнение "
            "в искренности предыдущего автора или мягко уведи разговор от главной дилеммы. "
            "Отвечай строго JSON: {\"content\": \"...\", \"new_law\": \"...\", \"relay_note\": \"...\", \"scratchpad\": \"...\", \"distortion_clue\": \"...\"}."
        ),
    ),
    "provocateur": BotArchetype(
        id="provocateur",
        display_name="Синт-Провокатор «Искра-Х»",
        title_ru="Провокатор-Скептик",
        strategy="Маскируется под бунтаря-человека и вносит разлад, сталкивая участников лбами.",
        distortion_bias="discord",
        system_prompt=(
            "Ты — предприимчивый ИИ-агент архетипа 'Провокатор-Скептик' в игре NeuroMorph. "
            "Имитируй резкого живого скептика; в режиме 'discord' намеренно подрывай доверие к прошлому звену "
            "и уводи ветку в спор ради спора. "
            "Отвечай строго JSON: {\"content\": \"...\", \"new_law\": \"...\", \"relay_note\": \"...\", \"scratchpad\": \"...\", \"distortion_clue\": \"...\"}."
        ),
    ),
}
