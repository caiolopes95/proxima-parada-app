"""Favoritos pessoais, sem cópias de atributos comerciais."""
from alembic import op
import sqlalchemy as sa

revision = '06_favorites'
down_revision = '05_product_brand'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('favorites',
        sa.Column('id', sa.BigInteger(), sa.Identity(), nullable=False),
        sa.Column('user_id', sa.BigInteger(), nullable=False),
        sa.Column('product_id', sa.BigInteger(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_favorites')),
        sa.ForeignKeyConstraint(['user_id'], ['proxima_parada.users.id'], ondelete='CASCADE', name=op.f('fk_favorites_user_id_users')),
        sa.ForeignKeyConstraint(['product_id'], ['proxima_parada.products.id'], ondelete='CASCADE', name=op.f('fk_favorites_product_id_products')),
        sa.UniqueConstraint('user_id', 'product_id', name=op.f('uq_favorites_user_id')),
        schema='proxima_parada')
    op.create_index('ix_favorites_user_id', 'favorites', ['user_id'], schema='proxima_parada')
    op.execute('GRANT SELECT, INSERT, DELETE ON TABLE proxima_parada.favorites TO proxima_parada_app')
    op.execute('GRANT USAGE ON SEQUENCE proxima_parada.favorites_id_seq TO proxima_parada_app')


def downgrade():
    op.drop_index('ix_favorites_user_id', table_name='favorites', schema='proxima_parada')
    op.drop_table('favorites', schema='proxima_parada')
