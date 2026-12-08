"""Permissão mínima para exclusão de endereço na Entrega 4, sem alteração estrutural."""

from alembic import op

revision = "04_auth_address_delete"
down_revision = "03cdc7d07d48"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("GRANT DELETE ON TABLE proxima_parada.user_addresses TO proxima_parada_app")


def downgrade():
    op.execute("REVOKE DELETE ON TABLE proxima_parada.user_addresses FROM proxima_parada_app")
