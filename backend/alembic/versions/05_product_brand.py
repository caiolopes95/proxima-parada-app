"""Marca obrigatória; backfill aditivo dos catálogos original e escolar."""
from alembic import op
import sqlalchemy as sa

revision = '05_product_brand'
down_revision = '04_auth_address_delete'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('products', sa.Column('brand', sa.String(100), nullable=True), schema='proxima_parada')
    op.execute("""UPDATE proxima_parada.products SET brand = CASE sku
        WHEN 'ML-001' THEN 'Atlas Travel'
        WHEN 'ML-002' THEN 'Atlas Travel'
        WHEN 'CT-002' THEN 'Atlas Travel'
        WHEN 'TG-001' THEN 'Atlas Travel'
        WHEN 'NC-002' THEN 'Atlas Travel'
        WHEN 'MC-001' THEN 'Urban Way'
        WHEN 'MC-002' THEN 'Urban Way'
        WHEN 'CT-001' THEN 'Urban Way'
        WHEN 'NC-001' THEN 'Urban Way'
        WHEN 'PB-001' THEN 'Urban Way'
        WHEN 'ES-001' THEN 'Urban Way'
        WHEN 'ES-003' THEN 'Urban Way'
        WHEN 'ES-008' THEN 'Urban Way'
        WHEN 'ML-003' THEN 'Nord Journey'
        WHEN 'MC-004' THEN 'Nord Journey'
        WHEN 'OR-003' THEN 'Nord Journey'
        WHEN 'GT-004' THEN 'Nord Journey'
        WHEN 'AL-001' THEN 'Comfort Trip'
        WHEN 'AL-002' THEN 'Comfort Trip'
        WHEN 'MD-001' THEN 'Comfort Trip'
        WHEN 'MD-002' THEN 'Comfort Trip'
        WHEN 'GT-003' THEN 'Comfort Trip'
        WHEN 'MC-003' THEN 'Move On'
        WHEN 'MC-005' THEN 'Move On'
        WHEN 'DL-001' THEN 'Move On'
        WHEN 'GT-002' THEN 'Move On'
        WHEN 'PB-003' THEN 'Move On'
        WHEN 'ML-004' THEN 'Horizon'
        WHEN 'ML-005' THEN 'Horizon'
        WHEN 'CT-003' THEN 'Horizon'
        WHEN 'TG-002' THEN 'Horizon'
        WHEN 'GT-001' THEN 'Horizon'
        WHEN 'CT-004' THEN 'GoPack'
        WHEN 'KV-001' THEN 'GoPack'
        WHEN 'OR-001' THEN 'GoPack'
        WHEN 'OR-002' THEN 'GoPack'
        WHEN 'ES-002' THEN 'GoPack'
        WHEN 'ES-004' THEN 'GoPack'
        WHEN 'ES-005' THEN 'GoPack'
        WHEN 'ES-006' THEN 'GoPack'
        WHEN 'ES-007' THEN 'GoPack'
        WHEN 'ES-009' THEN 'GoPack'
        WHEN 'NC-003' THEN 'Easy Travel'
        WHEN 'GT-005' THEN 'Easy Travel'
        WHEN 'PB-002' THEN 'Easy Travel'
        ELSE 'Easy Travel' END""")
    op.alter_column('products', 'brand', nullable=False, schema='proxima_parada')
    op.create_check_constraint(op.f('ck_products_brand_nonempty'), 'products', "brand = btrim(brand) AND length(brand) > 0", schema='proxima_parada')
    op.create_index('ix_products_brand_lower', 'products', [sa.text('lower(brand)')], schema='proxima_parada')


def downgrade():
    op.drop_index('ix_products_brand_lower', table_name='products', schema='proxima_parada')
    op.drop_constraint('ck_products_brand_nonempty', 'products', type_='check', schema='proxima_parada')
    op.drop_column('products', 'brand', schema='proxima_parada')
