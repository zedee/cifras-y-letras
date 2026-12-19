# Cifras y Letras
Una app web para ponerte a prueba y jugar tu misma a los juegos de palabras y números de la misma manera que se hace en el concurso de televisión de RTVE "Cifras y Letras". Lo bueno, que puedes probar tantas veces como quieras. Lo malo, que no aparecen los maravillosos Aitor Albizua, ni David Calle ni Elena Herraiz, y dudo que acepten de ninguna manera tener sus "clones digitales" en este repo.

## Índice
1. [Preámbulo](#preámbulo)
2. [Prerrequisitos](#prerrequisitos)
3. [Instalación y uso en local](#instalación-y-uso-en-local-o-para-desarrollo)
4. [Docker y "Containerización"](#docker-y-containerización)
5. [Descargo de responsabilidad](#disclaimer--descargo-de-responsabilidad)
6. [Funcionalidad y personalización](#funcionalidad-y-personalización)

## Preámbulo
Lectura totalmente **opcional**, puedes ir directo a los [Prerrequisitos](#prerrequisitos)

Este proyecto empieza un fin de semana de noviembre, en el que después de unos meses de ir experimentando
y probando interacciones con diferentes modelos de lenguaje en un sistema con hardware bastante _limitado_ (16GB VRAM), he querido hacer una prueba más práctica de las capacidades reales de estas herramientas sin tener que gastarse (o invertir) 6000 pavazos en un RTX Spark ni depender de un contaminante y poco sostenible _datacenter_ (los agentes usados han corrido 100% en local).

Soy un fan del programa "Cifras y Letras", concurso de televisión que empecé a ver cuando iba al cole, y que ahora se emite en La 2 de Televisión Española (RTVE), y he querido hacer un pequeño experimento para ver si es posible llevar a cabo un proyecto de este calibre en el escaso tiempo libre que tengo, potenciando mis conocimientos de programación con un agente LLM, en este caso "gemma-4-12b-it-GGUF" (usando la cuantización Q5_K_XL). El modelo se puede descargar de Hugging Face: [google/gemma-4-12B-it](https://huggingface.co/google/gemma-4-12B-it) y con la cuantización Q5 funciona de fábula en una GPU que tenga almenos 16GB de VRAM. Si bien es un modelo generalista que no está especializado en código, la verdad es que me está dando unos resultados muy por encima de mis expectativas. He probado algo similar con Qwen 2.5 Coder, WizardCoder, Devstral y ni se acercan. Por ahora, este modelo es el que mejor resultado me ha dado para hacer la gestión completa de un proyecto, desde la arquitectura inicial, al código. (Bueno, y que también ofrece una ventana de contexto generosa). Por supuesto, aún me queda mucho por probar, pero por ahora, estoy cómodo con este.

Estamos en 2026 y hay que reconocer que las cosas han cambiado de la hostia desde que por allá a finales de los años 80 empecé a dar mis primeros pasos programando BASIC en un Amstrad CPC 6128 con 128KB de RAM. Sí, "KB", así es, **KILO**bytes... Aunque las bases teóricas de la IA empiezan por ahí a mediados del siglo XX con Alan Turing, y el imaginario se remonta miles de años atrás con el mito de Prometeo, es hoy en día cuando disponemos del hardware y la tecnología necesarias para poder materializarla y darle un uso práctico, cuando hace 40 años atrás disponer de algo así era pura ciencia-ficción. Así que, por qué no aprovechar esta oportunidad?

Tradicionalmente he sido bastante escéptico con esta tecnología, sobretodo por motivos éticos, ya que considero que a fecha de hoy, los principales desarrolladores de estas tecnologías no están siendo lo suficientemente responsables para garantizar transparencia y un uso seguro en beneficio de todos y que garantice el bien común, así como las implicaciones en cuanto a seguridad, sesgo, especulación económica, exceso de codicia, afán de poder y otras materias que nunca tienen importancia hasta que el problema o los peligros que pueden provocar se hacen realidad.

Por suerte hoy en día, que existan modelos de pesos abiertos está democratizando el acceso a la IA. Soy firme defensor del movimiento _Open Source_, y creo que es un pilar del progreso en general, ya que permite que la tecnología sea un bien común. Si quitas las barreras de acceso, la innovación deja de ser un privilegio de pocos y se convierte en una herramienta universal. Y ahí es a donde deberíamos avanzar todos. De ahí que el proyecto tenga una licencia MIT, que es la licencia que menos dolores de cabeza da, y de las más permisivas.

Este preámbulo me sirve también como dosis de humildad para mi mismo, -inicialmente bastante detractor de los modelos de IA-, para dar cuenta de cómo nos está cambiando esta tecnología, cuando la usamos de buena fe y como lo que es, una herramienta que te asiste. No es una historia de sumisión, sino más bien de aceptación y dejar atrás la resistencia al cambio. Quiero seguir estudiando y progresar con esta tecnología y hacer todo aquello que siempre he soñado hacer, pero que he dejado en el tintero por no disponer de tiempo (ni dinero, ni equipo) suficiente para materializarlo. 

También escribo este preámbulo (y lo pongo deliberadamente al principio del README), con la intención de dejar por escrito mi "autodefensa" de la mala fama que tiene el "vibecoding". Si bien es cierto que la parte "dura" del proceso, -que es picar el código-, no ha salido de la punta de mis dedos, sí que me he encargado de tunear la IA de acuerdo con mi hardware, probar decenas de otros modelos, diseñar el proyecto inicial, plantear la arquitectura, leer (y entender) el código generado, avanzar iteración tras interación con el "Agentic Loop" y obviamente realizar tareas divertidas como corregir bugs, y no tan divertidas (según se mire), como el QA. Al fin y al cabo, por A o por B, currar, se sigue currando. No es darle a un botón y que todo se haga de manera mágica. Si fuera así, perdería la gracia. Además, lo hago por hobby y pura diversión y no tengo que rendir cuentas a nadie.

En conclusión, no voy a profundizar ni a filosofar más en este humilde README. Dicho esto y que ya he podido dar mi opinión de manera abierta sobre el tema, vamos a detallar las instrucciones del repositorio.

## Prerrequisitos
- Python 3.10 o superior
- pip
- venv

## Instalación y uso en local o para desarrollo
- Clonar el repo (sin este primer paso, mal):
```
git clone <url-del-repositorio>
cd cifrasyletras
```
- Crear y activar el entorno virtual:
```
python3 -m venv venv
source venv/bin/activate
```
- Una vez dentro del venv, instalar las dependencias:
```
pip install -r requirements.txt
```
- Luego inicializar la base de datos SQLite:
```
python scripts/init_db.py
```
- Lanzar el servidor:
```
uvicorn backend.main:app --reload
```
- Finalmente, abrir un navegador e introducir la siguiente URL:
```
http://localhost:8000/
```

## Docker y "Containerización"
El proyecto se puede "Dockerizar" para poderlo desplegar de manera fácil, o bien usarlo en tu máquina local sin tener que instalar dependencias, aunque sí que probablemente tendrás que generar almenos la
base de datos SQLite.

### Prerequisitos para Docker
- Docker installed (obligatorio).
- Docker Compose: **solo** hace falta si eliges el Método 1; el Método 2 funciona con la CLI de Docker sola.
- O bien, Docker Desktop (en Windows/macOS trae ambas cosas).

### Método 1: Docker Compose (Sota-Caballo-Rey)
Si usas docker-compose es lo más fácil, porque ya se encarga de todo "automágicamente". No hace falta bindear puertos ni comerse la cabeza.

**Hace el build y arranca la aplicación**
```bash
docker-compose up --build
```

**Puedes ejecutarlo en modo "Detached" (lo que viene a ser en segundo plano)**
```bash
docker-compose up -d --build
```

**Parar y quitar los contenedores**
```bash
docker-compose down
```

### Método 2: Comandos por separado (hacerlo a "manija")
Si prefieres tener más control y usarlo sin Compose, puedes hacerlo también manualmente.

> ⚠️ **Ojo con `API_BASE`: en este método el archivo `.env` NO lo configura.**
> La lectura automática del `.env` es una función **exclusiva de Docker Compose**; ni `docker build`
> ni `docker run` consultan ese archivo por su cuenta. Y como `.env` además está listado en
> `.dockerignore`, no entra ni siquiera en el contexto de la imagen.
>
> Consecuencia real, vista al desplegar este proyecto: haces el build, arranca el contenedor y todo
> parece correcto — pero `backend/main.py` no encuentra la variable y cae al valor por defecto
> `http://localhost:8000`. El frontend se lo sirve vía `/api-config.js`, así que **cada navegador
> empieza a llamar a su propio `localhost`**: todas las peticiones fallan (`Failed to fetch`) sin
> ningún error en el build ni en los logs del contenedor que lo delate.
>
> Por eso la variable hay que pasársela al contenedor **en tiempo de ejecución**, no durante el build.

**Construir la imagen:**
```bash
docker build -t cifras-y-letras .
```

**Poner en marcha el contenedor (pasando `API_BASE` a mano):**
```bash
docker run -d --name game_instance \
  -p 8000:8000 \
  --restart unless-stopped \
  -e API_BASE="https://tudominio.example.com" \
  cifras-y-letras
```

**Alternativa reutilizando tu `.env`:** `--env-file .env` sí funciona con `docker run`, siempre que el archivo esté en formato plano (`API_BASE=...`, **sin** el prefijo `export` que acepta Compose):
```bash
docker run -d --name game_instance \
  -p 8000:8000 --restart unless-stopped \
  --env-file .env \
  cifras-y-letras
```

**Comprobar que la variable llegó de verdad al contenedor:**
```bash
docker exec game_instance env | grep API_BASE
```

Y desde el navegador, en la consola de la página desplegada: `window.CYL_API_BASE`. Debe devolverte
tu URL pública; si sale `undefined`, revisa además que el archivo `api-config.js` responda **200** y
no 404 (pestaña Network). `index.html` lo carga con ruta relativa, así que un proxy inverso que
modifique el prefijo de las URLs puede dejar de encontrarlo.

**Parar el contenedor:**
```bash
docker stop game_instance
```

#### Notas para el despliegue real (sin Compose)
- **La variable se fija al CREAR el contenedor.** Si editas `.env` después, `docker restart` no la
  recoloca: hay que recrear el contenedor (`docker rm -f game_instance` y volver a lanzar el
  `docker run`; con Compose, `--force-recreate`). Reconstruir la imagen tampoco ayuda — es una
  variable de runtime, no de build.
- **Usa la URL absoluta y pública**, con `https://` cuando el sitio se sirva por HTTPS. Si
  `API_BASE` apunta a `http://` desde una página segura, el navegador lo bloquea como *mixed content*
  y todo se rompe igual de silenciosamente.
- **Sin barra final.** `API_BASE=https://tudominio.example.com/` genera dobles barras (`//score`).
- **No la dejes vacía.** `-e API_BASE=` es un valor falso en JavaScript y el frontend vuelve al
  fallback `http://localhost:8000` (mira la primera línea de `frontend/apiservice.js`).
- **Desplegado con systemd, gunicorn o venv en vez de Docker**, olvídate del `.env`: uvicorn no lo
  lee automáticamente (solo con la bandera explícita `--env-file .env`, y ese archivo tampoco vive
  dentro del contenedor). Exporta la variable en la unidad/service:

  ```ini
  [Service]
  Environment=API_BASE=https://tudominio.example.com
  ExecStart=/ruta/al/venv/bin/uvicorn backend.main:app --host 0.0.0.0 --port 8000
  ```

## Funcionalidad y personalización

Modos de juego disponibles:

- **Normal**: rondas alternadas de números (40 s) y letras (30 s), puntuación acumulada.
- **Práctica**: toggles independientes de temporizador y de tipo de ronda (solo números / solo letras / mixtas).
- **Modo Directo (sin tiempo)**: cifras, letras y objetivo totalmente a tu elección; las figuras aparecen al instante.

Personalización visual:

- **Paletas de colores**: tres temas conmutables desde el desplegable sobre el pie de página
  ("Cálido & Atardecer" por defecto, "Atardecer", "Bosque"). La selección se guarda en
  `localStorage` y solo requiere editar los bloques `[data-theme]` en `frontend/style.css` para añadir más.
- **Configuración del frontend**: copia `.env.example` a `.env` y ajusta `API_BASE` según dónde
  sirvas la API (por defecto `http://localhost:8000`). Esa variable se lee en **tiempo de ejecución**
  y el backend la sirve al navegador como `/api-config.js`, así que desplegar no obliga a tocar ningún
  archivo fuente. Ten en cuenta que solo Docker Compose la recoge del `.env` por sí solo; con `docker run`
  hay que pasarla con `-e API_BASE=...` o `--env-file .env` (ver [Método 2](#método-2-comandos-por-separado-hacerlo-a-manija)).

Pruebas: `python3 -m pytest tests/` desde la raíz del proyecto. Las reglas completas de cada tipo
de ronda están en [`game-rules.md`](game-rules.md).

## Disclaimer / Descargo de responsabilidad
**English:**
This repository and the name "Cifras y Letras" are not affiliated with, sponsored by, or endorsed by the television program or any company associated with the same name. This is an independent project created for personal and experimental purposes and is not intended to replace, mimic, or represent the official brand.

**Español:**
Este repositorio y el nombre "Cifras y Letras" no están afiliados, patrocinados ni respaldados por el programa de televisión o cualquier empresa asociada con el mismo nombre. Este es un proyecto independiente creado con fines personales y experimentales, y no pretende sustituir, imitar ni representar la marca oficial.