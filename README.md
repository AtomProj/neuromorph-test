# NeuroMorph — Прототип v0.1

Коллективная логико-творческая веб-игра в мире **живой органической нейросети**, где люди выстраивают истинные нейроморфные связи, выявляя и переигрывая предприимчивых ИИ-агентов подлинной человеческой мыслью.

## Стек
- **Backend**: Python 3.12 + FastAPI + SQLAlchemy (async)
- **База данных**: PostgreSQL 16 + `pgvector` (векторная память тактик Мета-Наблюдателя и семантический поиск соседних историй)
- **Криптография (`NeuroChain`)**: `Ed25519` + `SHA-256` + двухфазный **Commit-then-Anchor** с `ParallelHash` + детерминированный **XOR-роутинг** по 4 независимым 64-битным срезам хеша
- **Frontend**: Vanilla HTML/CSS/JS + интерактивная биолюминесцентная Canvas-карта нейросети

## Быстрый запуск локально

```bash
# 1. Поднять PostgreSQL 16 + pgvector (или использовать локальный сервис)
docker compose up -d db

# 2. Создать окружение и установить зависимости
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# 3. Скопировать конфигурацию
cp .env.example .env

# 4. Запустить сервер
uvicorn backend.main:app --reload --port 8000
```

## Подключение реальных LLM для предприимчивых ботов

По умолчанию прототип работает в режиме `LLM_MODE=simulator` (встроенный русскоязычный адаптивный симулятор 4 архетипов — работает мгновенно без API-ключей).

Чтобы подключить живые LLM-модели (разные модели для разных архетипов ботов):
- **Через OpenRouter / OpenAI / локальный Ollama**: задайте в `.env`:
  ```env
  LLM_MODE=openai_compatible
  LLM_BASE_URL=https://openrouter.ai/api/v1
  LLM_API_KEY=...
  ```
- **Через Google Gemini API**:
  ```env
  LLM_MODE=gemini
  GEMINI_API_KEY=...
  ```

## Запуск тестов

```bash
pytest -v
```
