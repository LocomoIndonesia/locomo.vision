FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN groupadd --gid 10002 vision \
    && useradd --uid 10002 --gid 10002 --shell /usr/sbin/nologin --create-home vision \
    && mkdir -p /app /var/lib/locomo-vision \
    && chown -R 10002:10002 /app /var/lib/locomo-vision \
    && chmod 0700 /var/lib/locomo-vision

WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY --chown=10002:10002 app /app/app
COPY --chown=10002:10002 static /app/static

USER 10002:10002

EXPOSE 8260

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8260", "--no-server-header"]
