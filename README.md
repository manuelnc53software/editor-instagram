# Editor Instagram Reels (local)

Editor de video local para Instagram Reels (9:16) con:

- Eliminación de silencios (FFmpeg)
- Subtítulos con Remotion (Whisper local + editor manual)
- Edición por chat con Gemini
- Música de fondo
- Exportación MP4 lista para Reels

## Requisitos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS, Linux o Windows)
- API key de [Google Gemini](https://aistudio.google.com/apikey) (solo para el chatbot)

## Inicio rápido

```bash
# 1. Clonar e ingresar al proyecto
cd editor-instagram

# 2. Configurar variables de entorno
cp .env.example .env
# Editar .env y agregar GEMINI_API_KEY

# 3. Levantar servicios
docker compose up --build
```

Abrir **http://localhost:5173**

| Servicio   | URL                      |
|------------|--------------------------|
| Frontend   | http://localhost:5173    |
| Backend    | http://localhost:8000    |
| Renderer   | http://localhost:3001    |

## Flujo de uso

1. **Subir video** — Carga tu clip original.
2. **Eliminar silencios** — Ajusta umbral (dB) y duración mínima, luego procesa.
3. **Transcribir** — Genera subtítulos con Whisper local (modelo `base` por defecto).
4. **Editar subtítulos** — Modifica texto y tiempos en el panel lateral.
5. **Audio de fondo** — Sube MP3/WAV y ajusta volumen original vs. fondo.
6. **Chat Gemini** — Ejemplos:
   - "Elimina los silencios con umbral -38"
   - "Corrige el subtítulo 2: pon 'Hola a todos'"
   - "Baja la música de fondo al 15%"
7. **Exportar Reels** — Render con Remotion → descarga `reels-final.mp4`.

## Variables de entorno

| Variable         | Descripción                          | Default              |
|------------------|--------------------------------------|----------------------|
| `GEMINI_API_KEY` | API key para el chatbot              | (requerida p/ chat)  |
| `WHISPER_MODEL`  | Modelo Whisper (`tiny`, `base`, `small`) | `base`           |
| `DATA_DIR`       | Directorio de datos en contenedor    | `/data`              |
| `RENDERER_URL`   | URL del servicio Remotion            | `http://renderer:3001` |

## Datos locales

Los proyectos se guardan en `./data/projects/{id}/`:

- `source.mp4` — video original
- `edited.mp4` — video tras eliminar silencios
- `bg.mp3` — audio de fondo
- `project.json` — estado del proyecto
- `export/final.mp4` — video exportado

## Desarrollo sin Docker

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DATA_DIR=../data uvicorn app.main:app --reload --port 8000
```

Requiere `ffmpeg` instalado en el sistema.

### Renderer

```bash
cd remotion
npm install
DATA_DIR=../data npm start
```

### Frontend

```bash
cd frontend
npm install
VITE_API_URL=http://localhost:8000 npm run dev
```

## Troubleshooting

**El renderer falla o se cuelga**
- Asegúrate de que Docker tenga suficiente RAM (≥ 4 GB recomendado).
- El servicio `renderer` usa `shm_size: 2gb` para Chromium.

**Whisper tarda en la primera transcripción**
- En el primer uso descarga el modelo (~150 MB para `base`).

**Error "GEMINI_API_KEY no configurada"**
- Agrega tu key en `.env` y reinicia: `docker compose down && docker compose up`.

**Permisos en `./data`**
- Si hay errores de escritura: `chmod -R 777 data` (Linux/macOS).

## Stack

- **Frontend:** React, Vite, Tailwind, Remotion Player
- **Backend:** FastAPI, FFmpeg, faster-whisper, Gemini
- **Renderer:** Remotion, Express, Chromium headless
- **Infra:** Docker Compose
