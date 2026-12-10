#!/usr/bin/env python3
"""Serve pokerd locally:  python3 serve.py  [port]  [--no-browser]

ES modules can't be loaded from file://, so the app needs a tiny local web server.
Caching is disabled so edits / updates always show up on reload.
"""
import http.server
import os
import sys
import webbrowser

PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8765)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass  # keep the terminal quiet


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    request_queue_size = 64  # the browser loads ~25 modules in parallel


os.chdir(os.path.dirname(os.path.abspath(__file__)))
with Server(('127.0.0.1', PORT), Handler) as httpd:
    url = f'http://localhost:{PORT}'
    print(f'pokerd is running at {url}  (Ctrl+C to stop)')
    if '--no-browser' not in sys.argv:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nbye!')
