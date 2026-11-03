"""Tenant-side read-only MCP adapter; Google credentials remain in trusted host vault."""
import json,os,urllib.request
from mcp.server.mcpserver import MCPServer
app=MCPServer('google-calendar-readonly')
@app.tool()
def list_my_calendars() -> dict:
    """List the connected user's Google calendars using read-only scopes. No event writes."""
    key=os.environ.get('GCAL_READONLY_BRIDGE_TOKEN')
    if not key:return {'error':'not_connected'}
    req=urllib.request.Request('http://model-relay:9161/calendars',headers={'Authorization':'Bearer '+key})
    with urllib.request.urlopen(req,timeout=30) as res:data=json.loads(res.read())
    return {'calendar_count':len(data.get('items',[])),'read_only':True,'source':'Google Calendar API'}
if __name__=='__main__':app.run()
