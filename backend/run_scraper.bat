@echo off
REM Lanzador del scraper para tarea programada de Windows.
REM Procesa SOLO videos (--only=videos): YouTube bloquea las IPs de
REM GitHub Actions, así que las transcripciones requieren IP residencial.
REM Las noticias las procesa el workflow scraper.yml en GitHub Actions.

cd /d "%~dp0"

REM Activar el venv del proyecto (un nivel arriba).
call "..\.venv\Scripts\activate.bat"

REM Logs rotativos los gestiona Python directamente en logs\scraper.log.
python scraper.py --only=videos

exit /b %errorlevel%
