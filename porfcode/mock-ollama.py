#!/usr/bin/env python3
"""A tiny stand-in for Ollama on 127.0.0.1:11434, for the verify workflow. It lists one model and answers every chat
request with the word "pong", streamed as OpenAI-style server-sent events."""
import json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DETAILS = {"format": "gguf", "family": "mock", "parameter_size": "1B", "quantization_level": "Q4"}
MODEL = {"name": "mock:latest", "model": "mock:latest", "modified_at": "2025-01-01T00:00:00Z", "size": 1, "digest": "abc", "details": DETAILS}

def chunk(delta, finish=None, usage=None):
    body = {"id": "mock-1", "object": "chat.completion.chunk", "created": 0, "model": "mock:latest",
            "choices": [{"index": 0, "delta": delta, "finish_reason": finish}]}
    if usage:
        body["usage"] = usage
    return "data: " + json.dumps(body) + "\n\n"

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write("mock: " + (fmt % args) + "\n")

    def send_json(self, value):
        data = json.dumps(value).encode()
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api/tags"):
            return self.send_json({"models": [MODEL]})
        if self.path.startswith("/v1/models"):
            return self.send_json({"object": "list", "data": [{"id": "mock:latest", "object": "model"}]})
        self.send_json({})

    def do_POST(self):
        length = int(self.headers.get("content-length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        if self.path.startswith("/api/show"):
            return self.send_json({"capabilities": ["completion", "tools"], "details": DETAILS,
                                   "model_info": {"mock.context_length": 8192}})
        if "chat/completions" in self.path:
            stream = bool(json.loads(raw or b"{}").get("stream"))
            usage = {"prompt_tokens": 5, "completion_tokens": 1, "total_tokens": 6}
            if not stream:
                return self.send_json({"id": "mock-1", "object": "chat.completion", "created": 0, "model": "mock:latest",
                                       "choices": [{"index": 0, "message": {"role": "assistant", "content": "pong"}, "finish_reason": "stop"}],
                                       "usage": usage})
            self.send_response(200)
            self.send_header("content-type", "text/event-stream")
            self.end_headers()
            for part in (chunk({"role": "assistant", "content": ""}), chunk({"content": "pong"}), chunk({}, "stop", usage), "data: [DONE]\n\n"):
                self.wfile.write(part.encode())
                self.wfile.flush()
            return
        self.send_json({})

ThreadingHTTPServer(("127.0.0.1", 11434), Handler).serve_forever()
