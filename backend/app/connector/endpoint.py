"""The /mcp endpoint: checks the connector key, then hands the request to the MCP server."""

from contextlib import asynccontextmanager

from anyio import to_thread
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import Receive, Scope, Send

from app.connector import editing, planning, tools  # noqa: F401 - the first two register their tools
from app.services.connector_service import user_id_for_key


def _user_id(headers: Headers) -> int | None:
    scheme, _, key = headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer":
        key = headers.get("x-api-key", "")
    if not key:
        return None
    with tools.session_factory() as db:
        return user_id_for_key(db, key.strip())


class ConnectorEndpoint:
    def __init__(self) -> None:
        self._manager: StreamableHTTPSessionManager | None = None

    @asynccontextmanager
    async def run(self):
        # A manager can only run once, so each app start gets its own.
        manager = StreamableHTTPSessionManager(app=tools.server._mcp_server, stateless=True, json_response=True)
        async with manager.run():
            self._manager = manager
            try:
                yield
            finally:
                self._manager = None

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        user_id = await to_thread.run_sync(_user_id, Headers(scope=scope))
        if user_id is None:
            response = JSONResponse(
                {"detail": "Missing or invalid connector key"}, 401, headers={"WWW-Authenticate": "Bearer"}
            )
        elif scope["method"] != "POST":
            # No server-initiated messages and no sessions, so there is nothing to GET or DELETE.
            response = JSONResponse({"detail": "Method not allowed"}, 405, headers={"Allow": "POST"})
        elif self._manager is None:
            response = JSONResponse({"detail": "Connector is not running"}, 503)
        else:
            scope[tools.USER_ID_KEY] = user_id
            await self._manager.handle_request(scope, receive, send)
            return
        await response(scope, receive, send)


endpoint = ConnectorEndpoint()
