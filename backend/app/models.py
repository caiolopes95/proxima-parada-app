"""Modelo relacional da Fase 03; sem criação automática de tabelas."""

from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

SCHEMA = "proxima_parada"


class Base(DeclarativeBase):
    metadata = sa.MetaData(schema=SCHEMA, naming_convention={
        "pk": "pk_%(table_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "uq": "uq_%(table_name)s_%(column_0_name)s",
        "ix": "ix_%(table_name)s_%(column_0_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
    })


class NumericID:
    id: Mapped[int] = mapped_column(sa.BigInteger, sa.Identity(), primary_key=True)


class CreatedAt:
    created_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now())


class UpdatedAt:
    updated_at: Mapped[datetime] = mapped_column(
        sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now())


class User(NumericID, CreatedAt, UpdatedAt, Base):
    __tablename__ = "users"
    __table_args__ = (
        sa.CheckConstraint("role IN ('CLIENTE', 'ADMIN')", name="role"),
        sa.CheckConstraint("email = lower(btrim(email)) AND length(email) > 0", name="email_normalized"),
        sa.CheckConstraint("cpf IS NULL OR cpf ~ '^[0-9]{11}$'", name="cpf_format"),
        sa.CheckConstraint("role <> 'CLIENTE' OR cpf IS NOT NULL", name="client_cpf"),
    )
    first_name: Mapped[str] = mapped_column(sa.String(100))
    last_name: Mapped[str] = mapped_column(sa.String(100))
    email: Mapped[str] = mapped_column(sa.String(254), unique=True)
    cpf: Mapped[str | None] = mapped_column(sa.String(11))
    password_hash: Mapped[str] = mapped_column(sa.Text)
    role: Mapped[str] = mapped_column(sa.String(10), server_default="CLIENTE")


class UserAddress(NumericID, Base):
    __tablename__ = "user_addresses"
    __table_args__ = (
        sa.CheckConstraint("postal_code ~ '^[0-9]{8}$'", name="postal_code"),
        sa.CheckConstraint("state ~ '^[A-Z]{2}$'", name="state"),
    )
    user_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.users.id"), unique=True)
    postal_code: Mapped[str] = mapped_column(sa.String(8))
    street: Mapped[str] = mapped_column(sa.String(200))
    neighborhood: Mapped[str] = mapped_column(sa.String(100))
    city: Mapped[str] = mapped_column(sa.String(100))
    state: Mapped[str] = mapped_column(sa.String(2))
    number: Mapped[str] = mapped_column(sa.String(30))
    complement: Mapped[str | None] = mapped_column(sa.String(200))


class Category(NumericID, Base):
    __tablename__ = "categories"
    name: Mapped[str] = mapped_column(sa.String(50), unique=True)


class Product(NumericID, CreatedAt, UpdatedAt, Base):
    __tablename__ = "products"
    __table_args__ = (
        sa.CheckConstraint("sku ~ '^[A-Z]{2}-[0-9]{3}$'", name="sku_format"),
        sa.CheckConstraint("price > 0", name="price_positive"),
        sa.CheckConstraint("stock >= 0", name="stock_nonnegative"),
        sa.CheckConstraint("brand = btrim(brand) AND length(brand) > 0", name="brand_nonempty"),
        sa.Index('ix_products_brand_lower', sa.text('lower(brand)')),
    )
    sku: Mapped[str] = mapped_column(sa.String(6), unique=True)
    name: Mapped[str] = mapped_column(sa.String(200), index=True)
    brand: Mapped[str] = mapped_column(sa.String(100))
    category_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.categories.id"), index=True)
    product_type: Mapped[str] = mapped_column(sa.String(100))
    description: Mapped[str] = mapped_column(sa.Text)
    price: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2), index=True)
    size: Mapped[str] = mapped_column(sa.String(100))
    capacity: Mapped[str | None] = mapped_column(sa.String(100))
    stock: Mapped[int] = mapped_column(sa.Integer)
    is_active: Mapped[bool] = mapped_column(sa.Boolean, server_default=sa.true())
    image_filename: Mapped[str] = mapped_column(sa.String(200))
    characteristics: Mapped[str] = mapped_column(sa.Text)


class ProductColor(NumericID, Base):
    __tablename__ = "product_colors"
    __table_args__ = (sa.UniqueConstraint("product_id", "name"),)
    product_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.products.id"))
    name: Mapped[str] = mapped_column(sa.String(50))


class Favorite(NumericID, CreatedAt, Base):
    __tablename__ = 'favorites'
    __table_args__ = (sa.UniqueConstraint('user_id', 'product_id'),)
    user_id: Mapped[int] = mapped_column(sa.ForeignKey(f'{SCHEMA}.users.id', ondelete='CASCADE'), index=True)
    product_id: Mapped[int] = mapped_column(sa.ForeignKey(f'{SCHEMA}.products.id', ondelete='CASCADE'))


class AuthSession(CreatedAt, Base):
    __tablename__ = "auth_sessions"
    __table_args__ = (
        sa.CheckConstraint("expires_at > created_at AND expires_at <= created_at + interval '7 days'", name="expiry"),
    )
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), index=True)
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))


class RefreshToken(CreatedAt, Base):
    __tablename__ = "refresh_tokens"
    __table_args__ = (
        sa.CheckConstraint("token_hash ~ '^[0-9a-f]{64}$'", name="hash_format"),
        sa.CheckConstraint("expires_at > created_at", name="expiry"),
        sa.CheckConstraint("replaced_by_id IS NULL OR replaced_by_id <> id", name="replacement"),
    )
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(sa.ForeignKey(f"{SCHEMA}.auth_sessions.id"), index=True)
    token_hash: Mapped[str] = mapped_column(sa.String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), index=True)
    used_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    replaced_by_id: Mapped[UUID | None] = mapped_column(sa.ForeignKey(f"{SCHEMA}.refresh_tokens.id"))


class Order(NumericID, CreatedAt, Base):
    __tablename__ = "orders"
    __table_args__ = (
        sa.UniqueConstraint("user_id", "idempotency_key", name="uq_orders_user_id_idempotency_key"),
        sa.CheckConstraint("request_fingerprint ~ '^[0-9a-f]{64}$'", name="fingerprint"),
        sa.CheckConstraint("status = 'Concluído'", name="status"),
        sa.CheckConstraint("payment_method IN ('PIX', 'BOLETO', 'CREDIT_CARD')", name="payment_method"),
        sa.CheckConstraint("subtotal >= 0 AND shipping_total = 0 AND total = subtotal + shipping_total", name="totals"),
        sa.CheckConstraint("jsonb_typeof(buyer_snapshot) = 'object' AND jsonb_typeof(address_snapshot) = 'object'", name="snapshots"),
        sa.Index("ix_orders_user_id_created_at", "user_id", "created_at"),
    )
    user_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.users.id"))
    idempotency_key: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True))
    request_fingerprint: Mapped[str] = mapped_column(sa.String(64))
    status: Mapped[str] = mapped_column(sa.String(20), server_default="Concluído")
    payment_method: Mapped[str] = mapped_column(sa.String(20))
    subtotal: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2))
    shipping_total: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2), server_default="0")
    total: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2))
    buyer_snapshot: Mapped[dict] = mapped_column(JSONB)
    address_snapshot: Mapped[dict] = mapped_column(JSONB)


class OrderItem(NumericID, Base):
    __tablename__ = "order_items"
    __table_args__ = (
        sa.CheckConstraint("quantity > 0", name="quantity_positive"),
        sa.CheckConstraint("unit_price > 0 AND line_total = unit_price * quantity", name="line_total"),
    )
    order_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.orders.id"), index=True)
    product_id: Mapped[int] = mapped_column(sa.ForeignKey(f"{SCHEMA}.products.id"), index=True)
    sku: Mapped[str] = mapped_column(sa.String(6))
    name: Mapped[str] = mapped_column(sa.String(200))
    color: Mapped[str] = mapped_column(sa.String(50))
    size: Mapped[str] = mapped_column(sa.String(100))
    unit_price: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2))
    quantity: Mapped[int] = mapped_column(sa.Integer)
    line_total: Mapped[Decimal] = mapped_column(sa.Numeric(12, 2))
