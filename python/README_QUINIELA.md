# Quiniela Mundial

Aplicacion web en Python/Flask para una quiniela por rondas eliminatorias.

## Funciones

- Registro y login de usuarios.
- Usuario administrador para configurar rondas, partidos y resultados.
- Ventanas de edicion por ronda con `opens_at` y `closes_at`.
- Bloqueo automatico: fuera de la ventana de una ronda nadie puede modificar pronosticos.
- Puntuacion basica: 3 puntos por resultado exacto, 1 punto por acertar ganador/empate.
- Clasificacion general.

## Desarrollo local

```bash
cd /home/carlos/dev/vscode-test
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
export FLASK_APP=app.py
export QUINIELA_SECRET_KEY='cambia-esto-en-produccion'
flask init-db
ADMIN_PASSWORD='elige-un-password' flask create-admin
flask run --host 0.0.0.0 --port 5000
```

## Produccion en VPS

Para VPS 2 o VPS 4, esta base va sobrada con SQLite si el trafico es moderado. Si esperas muchos usuarios simultaneos, VPS 4 te da mas margen y luego se puede cambiar a PostgreSQL.

Ejemplo con Gunicorn:

```bash
cd /home/carlos/dev/vscode-test
. .venv/bin/activate
export QUINIELA_SECRET_KEY='una-clave-larga-y-random'
gunicorn -w 2 -b 127.0.0.1:8000 app:app
```

Delante conviene poner Nginx con HTTPS y proxy hacia `127.0.0.1:8000`.
