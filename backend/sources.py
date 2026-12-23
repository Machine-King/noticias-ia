"""Configuración de fuentes a scrapear.

Para añadir una fuente nueva:

- Portales: añade un dict a RSS_FEEDS con `name` y `url` del feed RSS. Con
  `tags`, solo entran las noticias que lleven alguna de esas etiquetas.

- YouTube: añade un dict a YOUTUBE_CHANNELS con `name` y `channel_id`.
  Cómo conseguir el channel_id (formato `UC` + 22 caracteres):
    1. Abre el canal en el navegador (https://www.youtube.com/@HANDLE).
    2. Ctrl+U para ver el código fuente.
    3. Ctrl+F y busca "browse_id" o `"channelId":"UC` — está ahí.
  Tras añadir, ejecuta `python healthcheck.py` para validar.
"""

# Portales y blogs sobre IA y tecnología (feeds RSS). La web va dirigida a quien
# trabaja con IA. Lo que no está en español se titula y se resume en español.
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
    {
        "name": "Hipertextual IA",
        "url": "https://hipertextual.com/inteligencia-artificial/feed",
    },
    {
        "name": "Marketing4eCommerce IA",
        "url": "https://marketing4ecommerce.net/tag/inteligencia-artificial/feed/",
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
    # Novedades contadas por quien hace las herramientas (en inglés).
    {
        "name": "Claude (Anthropic)",
        "url": "https://claude.com/blog/rss.xml",
    },
    {
        "name": "OpenAI",
        "url": "https://openai.com/news/rss.xml",
        # Lo demás son sobre todo casos de clientes y notas de empresa.
        "tags": ["Product", "Release"],
    },
    {
        "name": "Google Gemini",
        "url": "https://blog.google/products/gemini/rss/",
    },
    {
        "name": "Mistral AI",
        "url": "https://mistral.ai/rss.xml",
    },
    # Uso de la IA en el trabajo, programando o no (en inglés).
    {
        "name": "GitHub Blog IA",
        "url": "https://github.blog/ai-and-ml/feed/",
    },
    {
        "name": "InfoQ IA",
        "url": "https://feed.infoq.com/ai-ml-data-eng/",
    },
    {
        "name": "One Useful Thing",
        "url": "https://www.oneusefulthing.org/feed",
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
