from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Literal, Sequence

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

GENESIS_PREV_HASH = "0" * 64
SliceName = Literal["next_conductor", "parallel_partner", "witness_quorum", "world_synapse"]

# 256-битный SHA-256 (64 hex-символа) делится на 4 независимых 64-битных среза (по 16 hex-символов)
SLICE_RANGES: dict[SliceName, tuple[int, int]] = {
    "world_synapse": (0, 16),       # старшие 64 бита — синаптическое сцепление с соседним узлом мира
    "witness_quorum": (16, 32),     # верхние срединные 64 бита — выбор кворума Свидетелей
    "parallel_partner": (32, 48),   # нижние срединные 64 бита — выбор параллельного Резонатора / Искателя
    "next_conductor": (48, 64),     # младшие 64 бита — выбор следующего Проводника цепочки
}


@dataclass(frozen=True)
class KeyPair:
    """Криптографическая пара Ed25519 в hex-формате."""

    private_key_hex: str
    public_key_hex: str


@dataclass(frozen=True)
class RoutingCandidate:
    """Кандидат в пуле слепого роутинга."""

    participant_id: str
    ephemeral_hash: str
    is_human: bool


@dataclass(frozen=True)
class RoutingDecision:
    """Проверяемый результат XOR-роутинга по битовому срезу хеша."""

    participant_id: str
    ephemeral_hash: str
    slice_name: SliceName
    target_slice_hex: str
    candidate_slice_hex: str
    xor_distance_hex: str
    xor_distance_int: int


@dataclass(frozen=True)
class LinkVerificationItem:
    step_index: int
    link_hash: str
    commit_valid: bool
    signature_valid: bool
    chain_hash_valid: bool
    prev_link_continuous: bool
    consensus_valid: bool = True
    consensus_status: str = "finalized"

    @property
    def is_valid(self) -> bool:
        base_ok = (
            self.commit_valid
            and self.signature_valid
            and self.prev_link_continuous
            and self.consensus_valid
        )
        if self.consensus_status == "finalized":
            return base_ok and self.chain_hash_valid
        return base_ok


def generate_keypair() -> KeyPair:
    """Генерирует новую пару ключей Ed25519 для участника (человека или ИИ-агента)."""
    private_key = Ed25519PrivateKey.generate()
    public_key = private_key.public_key()
    priv_bytes = private_key.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    pub_bytes = public_key.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    return KeyPair(private_key_hex=priv_bytes.hex(), public_key_hex=pub_bytes.hex())


def derive_ephemeral_hash(
    public_key_hex: str,
    epoch_salt: str,
    role_tag: str = "neuron",
) -> str:
    """Вычисляет одноразовый эфемерный публичный хеш участника для текущей эпохи.

    Внутри цепочки система оперирует только этим хешем — это обеспечивает
    слепоту при роутинге и оценке, сохраняя криптографическую доказуемость вклада.
    """
    payload = f"NM_EPHEMERAL_V1|{public_key_hex}|{epoch_salt}|{role_tag}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def compute_content_commit(
    content: str,
    logic_laws: Sequence[str],
    relay_note: str,
    ephemeral_hash: str,
) -> str:
    """Фаза 1 (Commit): фиксирует содержание и логику ДО раскрытия ParallelHash.

    Предотвращает grinding-атаки (подбор слов ради нужных цифр итогового хеша).
    """
    canonical = json.dumps(
        {
            "v": 1,
            "content": content.strip(),
            "logic_laws": [law.strip() for law in logic_laws if law.strip()],
            "relay_note": relay_note.strip(),
            "ephemeral_hash": ephemeral_hash,
        },
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def compute_parallel_hash(
    parallel_content: str,
    parallel_ephemeral_hash: str,
    world_pulse_seed: str,
) -> str:
    """Вычисляет ParallelHash от параллельного действия (Резонатора / соседней ветви)."""
    payload = (
        f"NM_PARALLEL_V1|{parallel_content.strip()}|{parallel_ephemeral_hash}|{world_pulse_seed}"
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def sign_consensus_attestation(
    private_key_hex: str,
    content_commit: str,
    parallel_hash: str,
    side_role: str,
    verdict: str,
) -> str:
    """Подписывает аттестацию независимой стороны консенсуса приватным ключом Ed25519."""
    private_key = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(private_key_hex))
    message = f"NM_ATTEST_V1|{content_commit}|{parallel_hash}|{side_role}|{verdict}".encode("utf-8")
    return private_key.sign(message).hex()


def verify_consensus_attestation(
    public_key_hex: str,
    signature_hex: str,
    content_commit: str,
    parallel_hash: str,
    side_role: str,
    verdict: str,
) -> bool:
    """Проверяет Ed25519-подпись аттестации одной из сторон консенсуса."""
    try:
        public_key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(public_key_hex))
        message = f"NM_ATTEST_V1|{content_commit}|{parallel_hash}|{side_role}|{verdict}".encode("utf-8")
        public_key.verify(bytes.fromhex(signature_hex), message)
        return True
    except (InvalidSignature, ValueError):
        return False


def compute_consensus_root(attestations: Sequence[dict]) -> str:
    """Вычисляет канонический SHA-256 корень по подписям всех сторон консенсуса."""
    canonical_items = sorted(
        [
            [
                str(a.get("side_role", "")),
                str(a.get("signer_ephemeral", "")),
                str(a.get("verdict", "")),
                str(a.get("signature_hex", "")),
            ]
            for a in attestations
        ]
    )
    payload = json.dumps(canonical_items, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def compute_pending_link_hash(
    content_commit: str,
    parallel_hash: str,
    step_index: int,
) -> str:
    """Временный 64-символьный hex-хеш блока до полного консенсуса 3 сторон."""
    payload = f"NM_PENDING_V1|{content_commit}|{parallel_hash}|{step_index}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def compute_link_hash(
    prev_hash: str,
    content_commit: str,
    parallel_hash: str,
    step_index: int,
    consensus_root: str = "",
) -> str:
    """Фаза 2 (Synaptic Anchor): сцепляет прошлый хеш, коммит, параллельный хеш и корень консенсуса.

    Без consensus_root сохраняется обратная совместимость (NM_LINK_V1).
    С consensus_root блок запечатывается полным многосторонним консенсусом (NM_LINK_V2).
    """
    if consensus_root:
        payload = (
            f"NM_LINK_V2|{prev_hash}|{content_commit}|{parallel_hash}|{consensus_root}|{step_index}"
        ).encode("utf-8")
    else:
        payload = f"NM_LINK_V1|{prev_hash}|{content_commit}|{parallel_hash}|{step_index}".encode(
            "utf-8"
        )
    return hashlib.sha256(payload).hexdigest()


def sign_commit(private_key_hex: str, content_commit: str, prev_hash: str, step_index: int) -> str:
    """Подписывает коммит звена приватным ключом Ed25519."""
    private_key = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(private_key_hex))
    message = f"NM_SIG_V1|{prev_hash}|{content_commit}|{step_index}".encode("utf-8")
    return private_key.sign(message).hex()


def verify_commit_signature(
    public_key_hex: str,
    signature_hex: str,
    content_commit: str,
    prev_hash: str,
    step_index: int,
) -> bool:
    """Проверяет Ed25519-подпись звена по публичному ключу автора."""
    try:
        public_key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(public_key_hex))
        message = f"NM_SIG_V1|{prev_hash}|{content_commit}|{step_index}".encode("utf-8")
        public_key.verify(bytes.fromhex(signature_hex), message)
        return True
    except (InvalidSignature, ValueError):
        return False


def extract_hash_slices(hash_hex: str) -> dict[SliceName, str]:
    """Разрезает 256-битный hex-хеш на 4 независимых 64-битных среза."""
    if len(hash_hex) != 64:
        raise ValueError(f"Expected 64-char SHA-256 hex digest, got length {len(hash_hex)}")
    return {name: hash_hex[start:end] for name, (start, end) in SLICE_RANGES.items()}


def route_candidates_by_slice(
    link_hash: str,
    slice_name: SliceName,
    candidates: Sequence[RoutingCandidate],
) -> list[RoutingDecision]:
    """Ранжирует кандидатов по Kademlia XOR-близости к заданному 64-битному срезу хеша.

    Полностью детерминирован и проверяем любым участником после финала цепи.
    """
    if not candidates:
        return []

    target_slice_hex = extract_hash_slices(link_hash)[slice_name]
    target_int = int(target_slice_hex, 16)

    decisions: list[RoutingDecision] = []
    for candidate in candidates:
        cand_slice_hex = extract_hash_slices(candidate.ephemeral_hash)[slice_name]
        cand_int = int(cand_slice_hex, 16)
        dist_int = target_int ^ cand_int
        decisions.append(
            RoutingDecision(
                participant_id=candidate.participant_id,
                ephemeral_hash=candidate.ephemeral_hash,
                slice_name=slice_name,
                target_slice_hex=target_slice_hex,
                candidate_slice_hex=cand_slice_hex,
                xor_distance_hex=f"{dist_int:016x}",
                xor_distance_int=dist_int,
            )
        )

    decisions.sort(key=lambda d: (d.xor_distance_int, d.ephemeral_hash))
    return decisions


def compute_vote_commit(
    voter_ephemeral_hash: str,
    suspected_ai_steps: Sequence[int],
    best_human_step: int,
    nonce: str,
) -> str:
    """Commit-фаза слепой валидации (Commit-Reveal) для Фазы Резонанса."""
    payload = json.dumps(
        {
            "v": 1,
            "voter": voter_ephemeral_hash,
            "suspected_ai_steps": sorted(set(suspected_ai_steps)),
            "best_human_step": best_human_step,
            "nonce": nonce,
        },
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def verify_chain_records(records: Sequence[dict]) -> list[LinkVerificationItem]:
    """Полная независимая проверка целостности цепочки NeuroChain и подписей сторон консенсуса."""
    results: list[LinkVerificationItem] = []
    expected_prev = GENESIS_PREV_HASH

    for rec in sorted(records, key=lambda r: r["step_index"]):
        step_index = rec["step_index"]
        consensus_status = rec.get("consensus_status", "finalized")
        attestations = rec.get("consensus_attestations") or []
        consensus_root = rec.get("consensus_root", "") or ""

        recomputed_commit = compute_content_commit(
            content=rec["content"],
            logic_laws=rec.get("logic_laws", []),
            relay_note=rec.get("relay_note", ""),
            ephemeral_hash=rec["ephemeral_hash"],
        )
        commit_valid = recomputed_commit == rec["content_commit"]

        sig_valid = verify_commit_signature(
            public_key_hex=rec["public_key_hex"],
            signature_hex=rec["signature_hex"],
            content_commit=rec["content_commit"],
            prev_hash=rec["prev_hash"],
            step_index=step_index,
        )

        # Проверка подписей всех сторон консенсуса
        consensus_valid = True
        seen_roles: set[str] = set()
        approving_roles: set[str] = set()
        for att in attestations:
            side_role = str(att.get("side_role", ""))
            verdict = str(att.get("verdict", ""))
            pk = str(att.get("signer_public_key", ""))
            sig = str(att.get("signature_hex", ""))
            if not side_role or side_role in seen_roles:
                consensus_valid = False
                break
            seen_roles.add(side_role)
            if pk and sig:
                if not verify_consensus_attestation(
                    public_key_hex=pk,
                    signature_hex=sig,
                    content_commit=rec["content_commit"],
                    parallel_hash=rec["parallel_hash"],
                    side_role=side_role,
                    verdict=verdict,
                ):
                    consensus_valid = False
                    break
            if verdict == "approve":
                approving_roles.add(side_role)

        prev_continuous = rec["prev_hash"] == expected_prev

        if consensus_status == "finalized":
            if consensus_root:
                recomputed_root = compute_consensus_root(attestations)
                if recomputed_root != consensus_root or len(approving_roles) < 3:
                    consensus_valid = False
            recomputed_link_hash = compute_link_hash(
                prev_hash=rec["prev_hash"],
                content_commit=rec["content_commit"],
                parallel_hash=rec["parallel_hash"],
                step_index=step_index,
                consensus_root=consensus_root,
            )
            chain_hash_valid = recomputed_link_hash == rec["link_hash"]
            expected_prev = rec["link_hash"]
        else:
            # Нефинализированный или оспоренный блок не сдвигает запечатанный корень цепи
            chain_hash_valid = True

        results.append(
            LinkVerificationItem(
                step_index=step_index,
                link_hash=rec["link_hash"],
                commit_valid=commit_valid,
                signature_valid=sig_valid,
                chain_hash_valid=chain_hash_valid,
                prev_link_continuous=prev_continuous,
                consensus_valid=consensus_valid,
                consensus_status=consensus_status,
            )
        )

    return results
