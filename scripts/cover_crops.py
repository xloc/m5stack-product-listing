"""Measure display crops without modifying the original shop images."""

from io import BytesIO
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SAMPLE_SIZE = 320
FRAME_INSET = 10
LOGO = (234, 10, 310, 70)


def thumbnail_url(source):
    url = urlsplit(source)
    return urlunsplit(url._replace(query=urlencode([
        *parse_qsl(url.query), ("width", SAMPLE_SIZE),
    ])))


def has_blue_frame(image):
    pixels = image.load()

    def blue(x, y):
        red, green, blue = pixels[x, y]
        return blue - red > 40 and green - red > 28

    ends = (range(3), range(SAMPLE_SIZE - 3, SAMPLE_SIZE))
    middle = range(44, 235)
    horizontal = sum(any(sum(blue(x, y) for x in middle) > 155 for y in edge) for edge in ends)
    vertical = sum(any(sum(blue(x, y) for y in middle) > 155 for x in edge) for edge in ends)
    return horizontal + vertical >= 2


def silhouette(image):
    red, green, blue = image.split()
    return ImageChops.darker(ImageChops.darker(red, green), blue).point(
        lambda value: 255 if value < 248 else 0
    ).filter(ImageFilter.MedianFilter(3))


def measure(image, mode="auto"):
    """Return the product box and an optional corner to hide, in sample pixels."""
    if image.size != (SAMPLE_SIZE, SAMPLE_SIZE):
        return None
    framed = has_blue_frame(image)
    if not framed and mode == "auto":
        return None

    inset = FRAME_INSET if framed else 0
    edge = SAMPLE_SIZE - inset
    mask = silhouette(image.crop((inset, inset, edge, edge)))
    logo_box = None
    if framed:
        logo = tuple(value - inset for value in LOGO)
        logo_box = mask.crop(logo).getbbox()
        ImageDraw.Draw(mask).rectangle((logo[0], logo[1], logo[2] - 1, logo[3] - 1), fill=0)

    box = mask.getbbox()
    if not box:
        return None
    left, top, right, bottom = (value + inset for value in box)
    if min(right - left, bottom - top) < 10 or max(right - left, bottom - top) < 42:
        return None

    padding = max(5, round(max(right - left, bottom - top) * 0.035))
    crop = (
        max(left - padding, inset), max(top - padding, inset),
        min(right + padding, edge), min(bottom + padding, edge),
    )
    if not logo_box:
        return crop, None

    logo_left = LOGO[0] + logo_box[0]
    logo_bottom = LOGO[1] + logo_box[3]
    if crop[1] >= logo_bottom or crop[2] <= logo_left:
        return crop, None
    if top >= logo_bottom:
        return (crop[0], logo_bottom, crop[2], crop[3]), None
    if right <= logo_left:
        return (crop[0], crop[1], logo_left, crop[3]), None
    # On manually reviewed photos, omit the corner while keeping the rest of the
    # upper edge. This preserves protruding components elsewhere in the image.
    if mode == "corner":
        return crop, (logo_left, logo_bottom)
    return None


def crop_fields(source, source_size, thumbnail, override=None):
    override = override or {}
    with Image.open(BytesIO(thumbnail)) as raw:
        image = raw.convert("RGB")
    if "box" in override:
        result = (override["box"], None)
    else:
        result = measure(image, override.get("mode", "auto"))
    if result is None:
        return {}

    (left, top, right, bottom), corner = result
    original_width, original_height = source_size
    left_px, right_px = (round(value * original_width / SAMPLE_SIZE) for value in (left, right))
    top_px, bottom_px = (round(value * original_height / SAMPLE_SIZE) for value in (top, bottom))
    fields = {"imageCrop": [left_px, top_px, right_px - left_px, bottom_px - top_px]}
    if corner:
        fields["imageClip"] = [
            round((corner[0] - left) * 100 / (right - left), 1),
            round((corner[1] - top) * 100 / (bottom - top), 1),
        ]
    if "alternate" in override:
        fields["displayImage"] = source
    return fields
