# Build from the REPOSITORY ROOT (the image needs dermaswine_core/ and models/v2_e1/):
#   docker build -f backend/Dockerfile -t dermaswine-api:v2-e1-staging .
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu torch torchvision \
    && pip install --no-cache-dir -r backend/requirements.txt

COPY dermaswine_core ./dermaswine_core
COPY backend/main.py ./backend/main.py
COPY models/v2_e1 ./models/v2_e1

# Policy is config-only: policy2 (default) or policy1 (rollback). Same weights.
ENV DERMASWINE_POLICY=policy2
EXPOSE 8000

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
