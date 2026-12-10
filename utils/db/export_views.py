#!/usr/bin/env python3
"""Exporta totes les vistes de l'esquema public de Supabase a sql/views.sql amb els seus permisos."""

import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv

load_dotenv()

OUTPUT_FILE = Path(__file__).resolve().parent / "sql" / "export_views.sql"

QUERY = """
SELECT 
    'CREATE OR REPLACE VIEW ' || v.table_name || 
    CASE 
        WHEN c.reloptions IS NOT NULL THEN ' WITH (' || array_to_string(c.reloptions, ', ') || ')'
        ELSE ''
    END || 
    E' AS\n' || pg_get_viewdef(c.oid, true) || E';\n\n' ||
    'REVOKE ALL ON ' || v.table_name || E' FROM anon;\n' ||
    'GRANT SELECT ON ' || v.table_name || ' TO authenticated;'
FROM information_schema.views v
JOIN pg_class c ON c.relname = v.table_name
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = v.table_schema
WHERE v.table_schema = 'public'
  AND c.relkind = 'v'
ORDER BY v.table_name;
"""


def export_views() -> None:
    db_url = os.environ["DATABASE_URL"]
    with psycopg.connect(db_url) as conn, conn.cursor() as cur:
        cur.execute(QUERY)
        rows = cur.fetchall()

    ddl_blocks = [row[0] for row in rows]
    content = (
        "\n\n-- ---------------------------------------------------------\n\n".join(
            ddl_blocks
        )
        + "\n"
    )
    OUTPUT_FILE.write_text(content, encoding="utf-8")
    print(f"✅ S'han exportat {len(ddl_blocks)} vistes a {OUTPUT_FILE}")


if __name__ == "__main__":
    export_views()
