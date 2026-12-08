# -*- coding: utf-8 -*-
import http.server
import socketserver
import socket

PORT = 8000

def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "localhost"

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/manifest+json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
    }

if __name__ == "__main__":
    local_ip = get_local_ip()
    print("=" * 60)
    print(" 信長の野望 PWA ローカルサーバー起動中")
    print(f" PC確認用 URL     : http://localhost:{PORT}")
    print(f" AndroidスマホURL : http://{local_ip}:{PORT}")
    print(" ※同じWi-Fiに接続したAndroidのChromeで上記URLを開いてください")
    print(" 終了するには Ctrl+C を押してください")
    print("=" * 60)
    with socketserver.TCPServer(("", PORT), Handler) as httpd:
        httpd.serve_forever()
