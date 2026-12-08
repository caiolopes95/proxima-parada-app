"""Validações de conta; campos privilegiados e desconhecidos são recusados."""

import re
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator, model_validator

Name = Annotated[str, Field(min_length=1, max_length=100)]
UF = set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split())


def normalize_email(value):
    return value.strip().lower() if isinstance(value, str) else value


def valid_cpf(value):
    if value is None:
        return value
    if not re.fullmatch(r"[0-9]{11}|[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}", value):
        raise ValueError("Formato de CPF inválido.")
    value = value.replace(".", "").replace("-", "")
    if not re.fullmatch(r"[0-9]{11}", value) or len(set(value)) == 1:
        raise ValueError("CPF inválido.")
    for length in (9, 10):
        digit = (sum(int(value[i]) * (length + 1 - i) for i in range(length)) * 10) % 11
        if int(value[length]) != (0 if digit == 10 else digit):
            raise ValueError("CPF inválido.")
    return value


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class AddressInput(InputModel):
    postal_code: Annotated[str, Field(pattern=r"^[0-9]{8}$")]
    street: Annotated[str, Field(min_length=1, max_length=200)]
    neighborhood: Name
    city: Name
    state: Annotated[str, Field(min_length=2, max_length=2)]
    number: Annotated[str, Field(min_length=1, max_length=30)]
    complement: Annotated[str | None, Field(max_length=200)] = None

    @field_validator("state")
    @classmethod
    def state_valid(cls, value):
        value = value.upper()
        if value not in UF:
            raise ValueError("UF inválida.")
        return value


class RegisterInput(InputModel):
    first_name: Name
    last_name: Name
    email: Annotated[EmailStr, Field(max_length=254)]
    cpf: str
    password: Annotated[SecretStr, Field(min_length=8, max_length=128)]
    address: AddressInput

    _email = field_validator("email", mode="before")(normalize_email)
    _cpf = field_validator("cpf")(valid_cpf)

    @field_validator("password")
    @classmethod
    def password_strength(cls, value):
        raw = value.get_secret_value()
        if not (any(c.isupper() for c in raw) and any(c.islower() for c in raw) and any(c.isdigit() for c in raw)):
            raise ValueError("Senha deve conter maiúscula, minúscula e número.")
        return value


class LoginInput(InputModel):
    email: Annotated[EmailStr, Field(max_length=254)]
    password: Annotated[SecretStr, Field(min_length=1, max_length=128)]
    _email = field_validator("email", mode="before")(normalize_email)


class ProfilePatch(InputModel):
    first_name: Name | None = None
    last_name: Name | None = None
    email: Annotated[EmailStr | None, Field(max_length=254)] = None
    cpf: str | None = None
    _email = field_validator("email", mode="before")(normalize_email)
    _cpf = field_validator("cpf")(valid_cpf)

    @model_validator(mode="after")
    def nonempty(self):
        if not self.model_fields_set or any(getattr(self, k) is None for k in self.model_fields_set):
            raise ValueError("Informe ao menos um campo não nulo.")
        return self


class AddressPatch(InputModel):
    postal_code: Annotated[str | None, Field(pattern=r"^[0-9]{8}$")] = None
    street: Annotated[str | None, Field(min_length=1, max_length=200)] = None
    neighborhood: Name | None = None
    city: Name | None = None
    state: Annotated[str | None, Field(min_length=2, max_length=2)] = None
    number: Annotated[str | None, Field(min_length=1, max_length=30)] = None
    complement: Annotated[str | None, Field(max_length=200)] = None

    @field_validator("state")
    @classmethod
    def state_valid(cls, value):
        return AddressInput.state_valid(value) if value is not None else value

    @model_validator(mode="after")
    def nonempty(self):
        if not self.model_fields_set or any(getattr(self, k) is None for k in self.model_fields_set if k != "complement"):
            raise ValueError("Informe campos válidos para atualização.")
        return self


class AddressResponse(AddressInput):
    id: int


class ProfileResponse(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: str
    role: str
    address: AddressResponse | None


class SessionResponse(BaseModel):
    user: ProfileResponse
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 1800


class PostalResponse(BaseModel):
    postal_code: str
    street: str
    neighborhood: str
    city: str
    state: str
