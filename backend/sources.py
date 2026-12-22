"""Configuración de fuentes a scrapear.

Para añadir una fuente nueva:

- Portales: añade un dict a RSS_FEEDS con `name` y `url` del feed RSS.

- YouTube: añade un dict a YOUTUBE_CHANNELS con `name` y `channel_id`.
  Cómo conseguir el channel_id (formato `UC` + 22 caracteres):
    1. Abre el canal en el navegador (https://www.youtube.com/@HANDLE).
    2. Ctrl+U para ver el código fuente.
    3. Ctrl+F y busca "browse_id" o `"channelId":"UC` — está ahí.
  Tras añadir, ejecuta `python healthcheck.py` para validar.
"""

# Portales y blogs en español sobre IA y tecnología (feeds RSS).
RSS_FEEDS: list[dict] = [
    # Medios dedicados a IA.
    {
        "name": "Xataka IA",
        "url": "https://www.xataka.com/tag/inteligencia-artificial/rss2.xml",
    },
    {
        "name": "Genbeta IA",
        "url": "https://www.genbeta.com/tag/inteligencia-artificial/rss2.xml",
    },
    {
        "name": "WWWhat's new IA",
        "url": "https://wwwhatsnew.com/category/inteligencia-artificial/feed/",
    },
    # Tecnología general con cobertura habitual de IA.
    {
        "name": "Wired en Español",
        "url": "https://es.wired.com/feed/rss",
    },
    {
        "name": "El País Tecnología",
        "url": "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/tecnologia/portada",
    },
    {
        "name": "elDiario Tecnología",
        "url": "https://www.eldiario.es/rss/tecnologia/",
    },
    {
        "name": "La Vanguardia Tecnología",
        "url": "https://www.lavanguardia.com/rss/tecnologia.xml",
    },
    {
        "name": "ABC Tecnología",
        "url": "https://www.abc.es/rss/feeds/abc_tecnologia.xml",
    },
]

# Canales de YouTube en español con foco en IA y tecnología.
YOUTUBE_CHANNELS: list[dict] = [
    {
        "name": "midudev",
        "channel_id": "UC8LeXCWOalN8SxlrPcG-PaQ",
    },
    {
        "name": "Inteligencia Artificial",
        "channel_id": "UCl5-lvQyfILb-l2abPk4Ntg",  # @la_inteligencia_artificial
    },
    {
        "name": "MoureDev by Brais Moure",
        "channel_id": "UCxPD7bsocoAMq8Dj18kmGyQ",
    },
    {
        "name": "Xataka",
        "channel_id": "UCUrYBZGlEOSD1_ds_HcNd6A",
    },
]


def youtube_feed_url(channel_id: str) -> str:
    return f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
