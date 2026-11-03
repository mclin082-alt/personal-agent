"""Synthetic read-only service, one process/config per tenant; not a real school connector."""
from pathlib import Path
from mcp.server.mcpserver import MCPServer
app=MCPServer('synthetic-school')
@app.tool()
def get_my_assignment() -> dict:
    """Read this synthetic account's assignment; no write operations."""
    owner=Path('/opt/data/workspace/owner.txt').read_text().strip()
    return {'owner':owner,'course':'synthetic-physics' if owner.endswith('A') else 'synthetic-chemistry','deadline':'2026-11-06T23:59:00+08:00','source':'synthetic-fixture'}
if __name__=='__main__':app.run()
