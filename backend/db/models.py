from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.config import settings
from backend.db.engine import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Participant(Base):
    """Участник сети (живой человек или синтетический ИИ-нейрон)."""

    __tablename__ = "participants"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    is_human: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    archetype: Mapped[str] = mapped_column(String(40), default="human", nullable=False)
    active_role: Mapped[str] = mapped_column(String(32), default="fantasist", nullable=False)

    public_key_hex: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    private_key_hex: Mapped[str] = mapped_column(String(64), nullable=False)
    ephemeral_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)

    impulse_balance: Mapped[float] = mapped_column(Float, default=12.0, nullable=False)
    resonance_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    presence_moments_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # 4 оси репутации NeuroMorph
    rep_architect: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    rep_visionary: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    rep_catalyst: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    rep_guardian: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StoryChain(Base):
    """Живая нейронная клетка / цепочка в Энергетическом Поле (RAG) NeuroMorph."""

    __tablename__ = "story_chains"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    story_format: Mapped[str] = mapped_column(String(40), default="parable", nullable=False)
    range_spec: Mapped[str] = mapped_column(String(240), nullable=False)
    target_length: Mapped[int] = mapped_column(Integer, default=5, nullable=False)

    # active | voting | awakened | dormant
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False, index=True)
    energy_field: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    coherence_score: Mapped[float] = mapped_column(Float, default=88.0, nullable=False)
    synchronicity_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    # Живой RAG и древовидное ветвление от близких по смыслу связей Энергетического Поля
    parent_chain_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("story_chains.id"), nullable=True
    )
    branch_depth: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rag_context_refs: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )

    # Рейтинг Умного ИИ-Куратора (Оригинальность, Логичность, Увлекательность)
    curator_originality: Mapped[float] = mapped_column(Float, default=70.0, nullable=False)
    curator_logic: Mapped[float] = mapped_column(Float, default=75.0, nullable=False)
    curator_engagement: Mapped[float] = mapped_column(Float, default=72.0, nullable=False)
    curator_score: Mapped[float] = mapped_column(Float, default=72.3, nullable=False, index=True)
    curator_note: Mapped[str] = mapped_column(Text, default="", nullable=False)

    # Человеческая подпитка энергией (репутацией) и логические задачи внутри узла
    human_energy_boost: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    human_boost_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_by_bg_bot: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    tasks_completed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Условия подключения к открытой связи (Синаптический ключ)
    entry_condition_type: Mapped[str] = mapped_column(String(32), default="none", nullable=False)
    entry_condition_label: Mapped[str] = mapped_column(
        String(80), default="Свободный вход", nullable=False
    )
    joined_by_player: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    human_victory: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    detection_accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    human_resonance_won: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    pos_x: Mapped[float] = mapped_column(Float, default=500.0, nullable=False)
    pos_y: Mapped[float] = mapped_column(Float, default=320.0, nullable=False)

    connected_chain_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("story_chains.id"), nullable=True
    )
    summary_embedding: Mapped[list[float] | None] = mapped_column(
        Vector(settings.embedding_dim), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    links: Mapped[list[ChainLink]] = relationship(
        "ChainLink",
        back_populates="chain",
        cascade="all, delete-orphan",
        order_by="ChainLink.step_index",
    )
    votes: Mapped[list[ResonanceVote]] = relationship(
        "ResonanceVote",
        back_populates="chain",
        cascade="all, delete-orphan",
    )


class ChainLink(Base):
    """Неизменяемое звено NeuroChain с Commit-then-Anchor, ParallelHash, Ed25519 и механикой искажений/доверия."""

    __tablename__ = "chain_links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    chain_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("story_chains.id", ondelete="CASCADE"), nullable=False, index=True
    )
    step_index: Mapped[int] = mapped_column(Integer, nullable=False)

    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("participants.id"), nullable=False
    )
    author_ephemeral_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    mask_label: Mapped[str] = mapped_column(String(40), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="conductor", nullable=False)

    content: Mapped[str] = mapped_column(Text, nullable=False)
    logic_laws: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    relay_note: Mapped[str] = mapped_column(Text, default="", nullable=False)

    # Социальная дедукция: скрытая ИИ-галлюцинация или разлад + ремонт синапса + доверие
    distortion_type: Mapped[str] = mapped_column(String(24), default="none", nullable=False)
    distortion_clue: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_repaired: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    repair_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    trust_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    trusted_by_player: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_quarantined: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Параллельное действие (Резонатор / Искатель / Пульс мира)
    parallel_role: Mapped[str] = mapped_column(String(32), default="resonator", nullable=False)
    parallel_author_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("participants.id"), nullable=True
    )
    parallel_ephemeral_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    parallel_content: Mapped[str] = mapped_column(Text, default="", nullable=False)

    # Криптография NeuroChain
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    content_commit: Mapped[str] = mapped_column(String(64), nullable=False)
    parallel_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    link_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    signature_hex: Mapped[str] = mapped_column(String(128), nullable=False)
    routing_audit: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)

    # Многосторонний консенсус финализации блока (3 независимые стороны)
    consensus_status: Mapped[str] = mapped_column(String(24), default="finalized", nullable=False)
    consensus_attestations: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    consensus_root: Mapped[str] = mapped_column(String(64), default="", nullable=False)

    bot_scratchpad: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    embedding: Mapped[list[float] | None] = mapped_column(
        Vector(settings.embedding_dim), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    chain: Mapped[StoryChain] = relationship("StoryChain", back_populates="links")
    author: Mapped[Participant] = relationship("Participant", foreign_keys=[author_id])
    parallel_author: Mapped[Participant | None] = relationship(
        "Participant", foreign_keys=[parallel_author_id]
    )


class ResonanceVote(Base):
    """Слепое голосование в Фазе Резонанса (Commit-Reveal)."""

    __tablename__ = "resonance_votes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    chain_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("story_chains.id", ondelete="CASCADE"), nullable=False, index=True
    )
    voter_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("participants.id"), nullable=False
    )
    voter_ephemeral_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    vote_commit_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    nonce: Mapped[str] = mapped_column(String(64), nullable=False)

    suspected_ai_steps: Mapped[list[int]] = mapped_column(JSON, default=list, nullable=False)
    best_human_step: Mapped[int] = mapped_column(Integer, nullable=False)
    reasoning_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    chain: Mapped[StoryChain] = relationship("StoryChain", back_populates="votes")


class BotTactic(Base):
    """Память Мета-Наблюдателя в pgvector: тактики и контр-ходы предприимчивых ботов."""

    __tablename__ = "bot_tactics"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    pattern_name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    observation: Mapped[str] = mapped_column(Text, nullable=False)
    counter_strategy: Mapped[str] = mapped_column(Text, nullable=False)
    times_observed: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(
        Vector(settings.embedding_dim), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class EchoCapsule(Base):
    """Слепая капсула намерения и взаимопомощи в сервисе «Эхо-Мост»."""

    __tablename__ = "echo_capsules"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("participants.id"), nullable=False
    )
    author_ephemeral_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    sphere_id: Mapped[str] = mapped_column(String(32), default="aid", nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    dilemma_text: Mapped[str] = mapped_column(Text, nullable=False)
    desired_real_step: Mapped[str] = mapped_column(String(260), default="", nullable=False)

    # open | sealed
    status: Mapped[str] = mapped_column(String(24), default="open", nullable=False, index=True)
    rag_anchor_chains: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    synthesis_hash: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    chosen_response_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    human_triumph: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    real_step_commitment: Mapped[str] = mapped_column(Text, default="", nullable=False)
    future_echo_done: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    future_echo_reflection: Mapped[str] = mapped_column(Text, default="", nullable=False)
    future_echo_hash: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    created_bridge_chain_id: Mapped[str | None] = mapped_column(String(36), nullable=True)

    embedding: Mapped[list[float] | None] = mapped_column(
        Vector(settings.embedding_dim), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    responses: Mapped[list[EchoResponse]] = relationship(
        "EchoResponse",
        back_populates="capsule",
        cascade="all, delete-orphan",
        order_by="EchoResponse.created_at",
    )


class EchoResponse(Base):
    """Слепой криптографически подписанный отклик (живой человек или замаскированный ИИ-трюк)."""

    __tablename__ = "echo_responses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    capsule_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("echo_capsules.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("participants.id"), nullable=False
    )
    author_ephemeral_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    mask_label: Mapped[str] = mapped_column(String(40), nullable=False)

    is_ai_disguised: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ai_trick_type: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    ai_trick_explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)

    content: Mapped[str] = mapped_column(Text, nullable=False)
    real_world_action: Mapped[str] = mapped_column(String(260), default="", nullable=False)
    signature_hex: Mapped[str] = mapped_column(String(128), nullable=False)

    selected_as_best: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    flagged_as_ai: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    capsule: Mapped[EchoCapsule] = relationship("EchoCapsule", back_populates="responses")

