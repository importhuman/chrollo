"""Security guards for incoming assistant requests and response tool logs."""

from __future__ import annotations

import json
from typing import Iterable

from fastapi import Request
from fastapi.responses import JSONResponse, Response
from starlette.middleware.base import BaseHTTPMiddleware


class DisallowedToolError(Exception):
    pass


class SecurityMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, *, allowed_tools: Iterable[str]) -> None:
        super().__init__(app)
        self.allowed_tools = set(allowed_tools)
        self.allowed_tools.add("detect_books")

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)

        if request.url.path != "/api/assistant":
            return response

        content_type = response.headers.get("content-type", "")
        if "application/json" not in content_type:
            return response

        body = b""
        async for chunk in response.body_iterator:
            body += chunk

        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            return response

        tool_logs = payload.get("tool_logs", [])
        if not isinstance(tool_logs, list):
            return JSONResponse({"detail": "Disallowed tool usage"}, status_code=403)
        for log in tool_logs:
            if log.get("tool") not in self.allowed_tools:
                return JSONResponse({"detail": "Disallowed tool usage"}, status_code=403)

        return Response(
            content=body,
            status_code=response.status_code,
            headers=dict(response.headers),
            media_type=response.media_type,
        )
