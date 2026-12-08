"""initial_schema

Revision ID: 03cdc7d07d48
Revises:
Create Date: 2026-11-13 17:44:24.117529
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '03cdc7d07d48'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # DDL qualificada e revisada; sem seeds ou contas iniciais.
    op.create_table('categories',
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_categories')),
    sa.UniqueConstraint('name', name=op.f('uq_categories_name')),
    schema='proxima_parada'
    )
    op.create_table('users',
    sa.Column('first_name', sa.String(length=100), nullable=False),
    sa.Column('last_name', sa.String(length=100), nullable=False),
    sa.Column('email', sa.String(length=254), nullable=False),
    sa.Column('cpf', sa.String(length=11), nullable=True),
    sa.Column('password_hash', sa.Text(), nullable=False),
    sa.Column('role', sa.String(length=10), server_default='CLIENTE', nullable=False),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("cpf IS NULL OR cpf ~ '^[0-9]{11}$'", name=op.f('ck_users_cpf_format')),
    sa.CheckConstraint("role <> 'CLIENTE' OR cpf IS NOT NULL", name=op.f('ck_users_client_cpf')),
    sa.CheckConstraint("role IN ('CLIENTE', 'ADMIN')", name=op.f('ck_users_role')),
    sa.CheckConstraint('email = lower(btrim(email)) AND length(email) > 0', name=op.f('ck_users_email_normalized')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users')),
    sa.UniqueConstraint('email', name=op.f('uq_users_email')),
    schema='proxima_parada'
    )
    op.create_table('auth_sessions',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("expires_at > created_at AND expires_at <= created_at + interval '7 days'", name=op.f('ck_auth_sessions_expiry')),
    sa.ForeignKeyConstraint(['user_id'], ['proxima_parada.users.id'], name=op.f('fk_auth_sessions_user_id_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_auth_sessions')),
    schema='proxima_parada'
    )
    op.create_index(op.f('ix_auth_sessions_expires_at'), 'auth_sessions', ['expires_at'], unique=False, schema='proxima_parada')
    op.create_index(op.f('ix_auth_sessions_user_id'), 'auth_sessions', ['user_id'], unique=False, schema='proxima_parada')
    op.create_table('orders',
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('idempotency_key', sa.UUID(), nullable=False),
    sa.Column('request_fingerprint', sa.String(length=64), nullable=False),
    sa.Column('status', sa.String(length=20), server_default='Concluído', nullable=False),
    sa.Column('payment_method', sa.String(length=20), nullable=False),
    sa.Column('subtotal', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('shipping_total', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('total', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('buyer_snapshot', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('address_snapshot', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("jsonb_typeof(buyer_snapshot) = 'object' AND jsonb_typeof(address_snapshot) = 'object'", name=op.f('ck_orders_snapshots')),
    sa.CheckConstraint("payment_method IN ('PIX', 'BOLETO', 'CREDIT_CARD')", name=op.f('ck_orders_payment_method')),
    sa.CheckConstraint("request_fingerprint ~ '^[0-9a-f]{64}$'", name=op.f('ck_orders_fingerprint')),
    sa.CheckConstraint("status = 'Concluído'", name=op.f('ck_orders_status')),
    sa.CheckConstraint('subtotal >= 0 AND shipping_total = 0 AND total = subtotal + shipping_total', name=op.f('ck_orders_totals')),
    sa.ForeignKeyConstraint(['user_id'], ['proxima_parada.users.id'], name=op.f('fk_orders_user_id_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_orders')),
    sa.UniqueConstraint('user_id', 'idempotency_key', name='uq_orders_user_id_idempotency_key'),
    schema='proxima_parada'
    )
    op.create_index('ix_orders_user_id_created_at', 'orders', ['user_id', 'created_at'], unique=False, schema='proxima_parada')
    op.create_table('products',
    sa.Column('sku', sa.String(length=6), nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('category_id', sa.BigInteger(), nullable=False),
    sa.Column('product_type', sa.String(length=100), nullable=False),
    sa.Column('description', sa.Text(), nullable=False),
    sa.Column('price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('size', sa.String(length=100), nullable=False),
    sa.Column('capacity', sa.String(length=100), nullable=True),
    sa.Column('stock', sa.Integer(), nullable=False),
    sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('image_filename', sa.String(length=200), nullable=False),
    sa.Column('characteristics', sa.Text(), nullable=False),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("sku ~ '^[A-Z]{2}-[0-9]{3}$'", name=op.f('ck_products_sku_format')),
    sa.CheckConstraint('price > 0', name=op.f('ck_products_price_positive')),
    sa.CheckConstraint('stock >= 0', name=op.f('ck_products_stock_nonnegative')),
    sa.ForeignKeyConstraint(['category_id'], ['proxima_parada.categories.id'], name=op.f('fk_products_category_id_categories')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_products')),
    sa.UniqueConstraint('sku', name=op.f('uq_products_sku')),
    schema='proxima_parada'
    )
    op.create_index(op.f('ix_products_category_id'), 'products', ['category_id'], unique=False, schema='proxima_parada')
    op.create_index(op.f('ix_products_name'), 'products', ['name'], unique=False, schema='proxima_parada')
    op.create_index(op.f('ix_products_price'), 'products', ['price'], unique=False, schema='proxima_parada')
    op.create_table('user_addresses',
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('postal_code', sa.String(length=8), nullable=False),
    sa.Column('street', sa.String(length=200), nullable=False),
    sa.Column('neighborhood', sa.String(length=100), nullable=False),
    sa.Column('city', sa.String(length=100), nullable=False),
    sa.Column('state', sa.String(length=2), nullable=False),
    sa.Column('number', sa.String(length=30), nullable=False),
    sa.Column('complement', sa.String(length=200), nullable=True),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.CheckConstraint("postal_code ~ '^[0-9]{8}$'", name=op.f('ck_user_addresses_postal_code')),
    sa.CheckConstraint("state ~ '^[A-Z]{2}$'", name=op.f('ck_user_addresses_state')),
    sa.ForeignKeyConstraint(['user_id'], ['proxima_parada.users.id'], name=op.f('fk_user_addresses_user_id_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_user_addresses')),
    sa.UniqueConstraint('user_id', name=op.f('uq_user_addresses_user_id')),
    schema='proxima_parada'
    )
    op.create_table('order_items',
    sa.Column('order_id', sa.BigInteger(), nullable=False),
    sa.Column('product_id', sa.BigInteger(), nullable=False),
    sa.Column('sku', sa.String(length=6), nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('color', sa.String(length=50), nullable=False),
    sa.Column('size', sa.String(length=100), nullable=False),
    sa.Column('unit_price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('line_total', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.CheckConstraint('quantity > 0', name=op.f('ck_order_items_quantity_positive')),
    sa.CheckConstraint('unit_price > 0 AND line_total = unit_price * quantity', name=op.f('ck_order_items_line_total')),
    sa.ForeignKeyConstraint(['order_id'], ['proxima_parada.orders.id'], name=op.f('fk_order_items_order_id_orders')),
    sa.ForeignKeyConstraint(['product_id'], ['proxima_parada.products.id'], name=op.f('fk_order_items_product_id_products')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_order_items')),
    schema='proxima_parada'
    )
    op.create_index(op.f('ix_order_items_order_id'), 'order_items', ['order_id'], unique=False, schema='proxima_parada')
    op.create_index(op.f('ix_order_items_product_id'), 'order_items', ['product_id'], unique=False, schema='proxima_parada')
    op.create_table('product_colors',
    sa.Column('product_id', sa.BigInteger(), nullable=False),
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.ForeignKeyConstraint(['product_id'], ['proxima_parada.products.id'], name=op.f('fk_product_colors_product_id_products')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_product_colors')),
    sa.UniqueConstraint('product_id', 'name', name=op.f('uq_product_colors_product_id')),
    schema='proxima_parada'
    )
    op.create_table('refresh_tokens',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('session_id', sa.UUID(), nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('replaced_by_id', sa.UUID(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("token_hash ~ '^[0-9a-f]{64}$'", name=op.f('ck_refresh_tokens_hash_format')),
    sa.CheckConstraint('expires_at > created_at', name=op.f('ck_refresh_tokens_expiry')),
    sa.CheckConstraint('replaced_by_id IS NULL OR replaced_by_id <> id', name=op.f('ck_refresh_tokens_replacement')),
    sa.ForeignKeyConstraint(['replaced_by_id'], ['proxima_parada.refresh_tokens.id'], name=op.f('fk_refresh_tokens_replaced_by_id_refresh_tokens')),
    sa.ForeignKeyConstraint(['session_id'], ['proxima_parada.auth_sessions.id'], name=op.f('fk_refresh_tokens_session_id_auth_sessions')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_refresh_tokens')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_refresh_tokens_token_hash')),
    schema='proxima_parada'
    )
    op.create_index(op.f('ix_refresh_tokens_expires_at'), 'refresh_tokens', ['expires_at'], unique=False, schema='proxima_parada')
    op.create_index(op.f('ix_refresh_tokens_session_id'), 'refresh_tokens', ['session_id'], unique=False, schema='proxima_parada')
    # Grants explícitos por tabela; nunca conceder sobre todas as tabelas futuras.
    permissions = {
        'categories': 'SELECT',
        'users': 'SELECT, INSERT, UPDATE',
        'user_addresses': 'SELECT, INSERT, UPDATE',
        'products': 'SELECT, INSERT, UPDATE',
        'product_colors': 'SELECT, INSERT, UPDATE, DELETE',
        'auth_sessions': 'SELECT, INSERT, UPDATE',
        'refresh_tokens': 'SELECT, INSERT, UPDATE',
        'orders': 'SELECT, INSERT',
        'order_items': 'SELECT, INSERT',
    }
    for table, rights in permissions.items():
        op.execute(f'REVOKE ALL ON TABLE proxima_parada.{table} FROM proxima_parada_app')
        op.execute(f'GRANT {rights} ON TABLE proxima_parada.{table} TO proxima_parada_app')
    for table in ('users', 'user_addresses', 'products', 'product_colors', 'orders', 'order_items'):
        op.execute(f'GRANT USAGE ON SEQUENCE proxima_parada.{table}_id_seq TO proxima_parada_app')
    op.execute('REVOKE ALL ON TABLE proxima_parada.alembic_version FROM proxima_parada_app')


def downgrade() -> None:
    # Disponível para manutenção futura; não executado na validação desta entrega.
    op.drop_index(op.f('ix_refresh_tokens_session_id'), table_name='refresh_tokens', schema='proxima_parada')
    op.drop_index(op.f('ix_refresh_tokens_expires_at'), table_name='refresh_tokens', schema='proxima_parada')
    op.drop_table('refresh_tokens', schema='proxima_parada')
    op.drop_table('product_colors', schema='proxima_parada')
    op.drop_index(op.f('ix_order_items_product_id'), table_name='order_items', schema='proxima_parada')
    op.drop_index(op.f('ix_order_items_order_id'), table_name='order_items', schema='proxima_parada')
    op.drop_table('order_items', schema='proxima_parada')
    op.drop_table('user_addresses', schema='proxima_parada')
    op.drop_index(op.f('ix_products_price'), table_name='products', schema='proxima_parada')
    op.drop_index(op.f('ix_products_name'), table_name='products', schema='proxima_parada')
    op.drop_index(op.f('ix_products_category_id'), table_name='products', schema='proxima_parada')
    op.drop_table('products', schema='proxima_parada')
    op.drop_index('ix_orders_user_id_created_at', table_name='orders', schema='proxima_parada')
    op.drop_table('orders', schema='proxima_parada')
    op.drop_index(op.f('ix_auth_sessions_user_id'), table_name='auth_sessions', schema='proxima_parada')
    op.drop_index(op.f('ix_auth_sessions_expires_at'), table_name='auth_sessions', schema='proxima_parada')
    op.drop_table('auth_sessions', schema='proxima_parada')
    op.drop_table('users', schema='proxima_parada')
    op.drop_table('categories', schema='proxima_parada')
