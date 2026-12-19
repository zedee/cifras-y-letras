# Use an official Python runtime as a parent image
FROM python:3.12-slim

# Set the working directory in the container
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy only the requirements first to leverage Docker cache
COPY requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy the entire project, including the 'data' folder (with your DB)
COPY . .

# Generate SQLite database
RUN python /app/scripts/init_db.py

# Expose the port FastAPI runs on
EXPOSE 8000

# Command to run the application.
#
# NOTE: API_BASE (served to the frontend as /api-config.js) is read from the environment
# at RUNTIME. `docker build` never loads the project .env file — that is a Compose-only
# feature — and .dockerignore excludes it, so nothing is baked into this image.
# Supply it when launching the container:
#   docker run -d -p 8000:8000 -e API_BASE="https://your-host" <image>
#   (or --env-file .env). Variables are fixed at container creation: recreate the
# container rather than `docker restart`-ing it, and a rebuild will not change anything.
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]