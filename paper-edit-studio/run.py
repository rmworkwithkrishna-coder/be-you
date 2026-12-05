"""Start Paper Edit Studio:  python run.py   then open http://localhost:8765"""
import argparse
import webbrowser

import uvicorn

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1", help="0.0.0.0 to reach it from other machines on your network")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()
    if not a.no_browser:
        webbrowser.open(f"http://localhost:{a.port}")
    uvicorn.run("studio.server:app", host=a.host, port=a.port)
