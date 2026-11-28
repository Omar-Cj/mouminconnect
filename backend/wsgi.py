"""WSGI entry point: `gunicorn wsgi:app` (run from backend/)."""
from app import create_app

app = create_app()
