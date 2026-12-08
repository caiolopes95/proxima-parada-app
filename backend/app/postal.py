"""Consulta ViaCEP com prazo total de cinco segundos e sem dependência de banco."""

import asyncio
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path
import httpx

from app.account_schemas import PostalResponse
from app.schemas import ErrorResponse

router = APIRouter(prefix="/api/v1", tags=["Endereços"], responses={
    404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}, 503: {"model": ErrorResponse},
})


@router.get("/postal-codes/{postal_code}", response_model=PostalResponse, summary="Consultar CEP com ViaCEP")
async def postal_code(postal_code: Annotated[str, Path(pattern=r"^[0-9]{8}$")]):
    try:
        async with asyncio.timeout(5):
            async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
                response = await client.get(f"https://viacep.com.br/ws/{postal_code}/json/")
                response.raise_for_status()
                data = response.json()
        if not isinstance(data, dict):
            raise ValueError()
        if data.get("erro"):
            raise HTTPException(404, detail={"code": "POSTAL_CODE_NOT_FOUND", "message": "CEP não encontrado."})
        if str(data.get("cep", "")).replace("-", "") != postal_code:
            raise ValueError()
        result = {name: data.get(key) or "" for name, key in (
            ("street", "logradouro"), ("neighborhood", "bairro"), ("city", "localidade"), ("state", "uf"),
        )}
        if not all(isinstance(value, str) for value in result.values()):
            raise ValueError()
        return PostalResponse(postal_code=postal_code, **result)
    except (TimeoutError, httpx.HTTPError, ValueError):
        raise HTTPException(503, detail={"code": "POSTAL_UNAVAILABLE", "message": "Consulta de CEP indisponível. Preencha o endereço manualmente."}) from None
