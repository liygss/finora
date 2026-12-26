"""Hitung vektor potongan teks, dengan cache di disk supaya teks yang sama tidak dihitung ulang."""

import hashlib
import json
import threading
from itertools import chain
from pathlib import Path

from app.config.logging import get_logger
from app.config.settings import resolve_writable_dir, settings
from app.llm.embedding_service import get_embeddings_batch

logger = get_logger(__name__)

UKURAN_KELOMPOK = 100

_kunci_cache = threading.Lock()


def _berkas_cache() -> Path:
    return Path(resolve_writable_dir(settings.EMBEDDINGS_DIR, "embeddings")) / "embedding_cache.json"


def _penanda_model() -> str:
    """Vektor dari model lain tidak boleh terpakai setelah pengaturan model diganti."""
    return f"{settings.EMBEDDING_PROVIDER.lower()}|{settings.EMBEDDING_MODEL}|{settings.EMBEDDING_DIMENSIONS}"


def _baca_cache() -> dict[str, list[float]]:
    try:
        isi = json.loads(_berkas_cache().read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (json.JSONDecodeError, OSError) as exc:
        logger.warning("Cache embedding tidak terbaca, dihitung ulang: %s", exc)
        return {}
    return isi["entries"] if isi.get("fingerprint") == _penanda_model() else {}


def _tambah_ke_cache(vektor_baru: dict[str, list[float]]) -> None:
    # Beberapa unggahan bisa diproses bersamaan, jadi cache dibaca ulang di dalam kunci.
    with _kunci_cache:
        isi = {"fingerprint": _penanda_model(), "entries": {**_baca_cache(), **vektor_baru}}
        berkas = _berkas_cache()
        sementara = berkas.with_suffix(".tmp")
        try:
            sementara.write_text(json.dumps(isi), encoding="utf-8")
            sementara.replace(berkas)
        except OSError as exc:
            logger.warning("Cache embedding tidak tersimpan: %s", exc)


def embed_chunks(daftar_teks: list[str]) -> list[list[float]]:
    kunci = [hashlib.sha256(teks.encode("utf-8")).hexdigest() for teks in daftar_teks]
    cache = _baca_cache()
    belum_ada = {k: teks for k, teks in zip(kunci, daftar_teks) if k not in cache}
    if belum_ada:
        logger.info("Menghitung %d vektor baru dari %d potongan teks.", len(belum_ada), len(daftar_teks))
        teks_baru = list(belum_ada.values())
        kelompok = (teks_baru[i:i + UKURAN_KELOMPOK] for i in range(0, len(teks_baru), UKURAN_KELOMPOK))
        vektor_baru = dict(zip(belum_ada, chain.from_iterable(map(get_embeddings_batch, kelompok))))
        _tambah_ke_cache(vektor_baru)
        cache |= vektor_baru
    return [cache[k] for k in kunci]
