"""Portable entry point; secrets are supplied by the process environment."""
import os
from pathlib import Path
from dotenv import load_dotenv
import uvicorn

def main():
    if os.getenv('APP_ENV', 'development') == 'development':
        load_dotenv(Path(__file__).resolve().parents[1] / '.env')
    local = os.getenv('APP_ENV', 'development') == 'development'
    host = os.getenv('BACKEND_HOST', '127.0.0.1' if local else '')
    port = os.getenv('BACKEND_PORT', '8000' if local else '')
    level = os.getenv('LOG_LEVEL', 'info' if local else 'warning')
    if not host or not port.isdigit() or not 0 < int(port) < 65536 or level not in ('critical', 'error', 'warning', 'info', 'debug'):
        raise SystemExit('Configure BACKEND_HOST, BACKEND_PORT e LOG_LEVEL válidos.')
    uvicorn.run('app.main:app', host=host, port=int(port), log_level=level, access_log=local, proxy_headers=False)

if __name__ == '__main__':
    main()
