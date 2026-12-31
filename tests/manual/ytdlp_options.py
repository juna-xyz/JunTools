"""Reads the commands of ytdlp-options.ts from standard input and asks yt-dlp what it makes of them."""
import json
import shlex
import sys

import yt_dlp
from yt_dlp.YoutubeDL import YoutubeDL

cases = json.load(sys.stdin)
failures = 0


def check(name, ok, detail=''):
    global failures
    failures += not ok
    if not ok:
        print('FAIL', name, detail)


for case in cases:
    argv = shlex.split(case['command'])
    parsed = yt_dlp.parse_options(['--ignore-config', *argv[1:]])
    options = case['options'] = parsed.ydl_opts
    check(case['command'], argv[0] == 'yt-dlp' and parsed.urls == [case['url']], f'links: {parsed.urls}')

    # Every video command converts to MP4, before a cover or metadata is added; an audio command never does
    steps = [step['key'] for step in options['postprocessors']]
    if '-x' in argv:
        ok = 'FFmpegVideoConvertor' not in steps and not options.get('postprocessor_args')
    else:
        convertor = steps.index('FFmpegVideoConvertor') if 'FFmpegVideoConvertor' in steps else -1
        ok = (
            convertor >= 0
            and options['postprocessors'][convertor]['preferedformat'] == 'mp4'
            and options['postprocessor_args'] == {'videoconvertor': ['-vf', 'format=yuv420p,crop']}
            and all(convertor < steps.index(later) for later in ('FFmpegMetadata', 'EmbedThumbnail') if later in steps)
        )
    check(case['command'], ok, f'steps: {steps}')


def video(id, codec, width, height, ext='mp4', sound='none', **more):
    return dict(format_id=id, vcodec=codec, acodec=sound, width=width, height=height, ext=ext, tbr=1000, protocol='https', url=f'https://x.invalid/{id}', **more)


def sound(id, codec, ext, bitrate):
    return dict(format_id=id, vcodec='none', acodec=codec, ext=ext, tbr=bitrate, protocol='https', url=f'https://x.invalid/{id}')


YOUTUBE_SOUND = [sound('140', 'mp4a.40.2', 'm4a', 128), sound('251', 'opus', 'webm', 130)]
SITES = {
    'youtube': [
        video('18', 'avc1.42001E', 640, 360, sound='mp4a.40.2'), *YOUTUBE_SOUND,
        video('135', 'avc1.4d401e', 853, 480), video('136', 'avc1.4d401f', 1280, 720), video('137', 'avc1.640028', 1920, 1080),
        video('247', 'vp9', 1280, 720, 'webm'), video('248', 'vp9', 1920, 1080, 'webm'), video('313', 'vp9', 3840, 2160, 'webm'),
        video('399', 'av01.0.08M.08', 1920, 1080), video('401', 'av01.0.12M.08', 3840, 2160),
    ],
    'shorts': [
        *YOUTUBE_SOUND, video('135', 'avc1.4d401e', 480, 854), video('136', 'avc1.4d401f', 720, 1280),
        video('137', 'avc1.640028', 1080, 1920), video('248', 'vp9', 1080, 1920, 'webm'),
    ],
    'tiktok': [
        video('h264_540', 'h264', 576, 1024, sound='aac'), video('h264_720', 'h264', 720, 1280, sound='aac'),
        video('h265_720', 'h265', 720, 1280, sound='aac'), video('h265_1080', 'h265', 1080, 1920, sound='aac'),
    ],
    'only VP9': [video('v', 'vp9', 1920, 1080, 'webm'), sound('a', 'opus', 'webm', 100)],
}
WANTED = {
    'wa': {'youtube': '136+140', 'shorts': '136+140', 'tiktok': 'h264_720', 'only VP9': 'v+a'},
    'fullhd': {'youtube': '137+140', 'shorts': '137+140', 'tiktok': 'h264_720', 'only VP9': 'v+a'},
    'hemat': {'youtube': '135+140', 'shorts': '135+140', 'only VP9': 'v+a'},
    'best': {'youtube': '401+251', 'only VP9': 'v+a'},
}
choices = 0
for case in cases:
    for site, wanted in WANTED.get(case.get('tag'), {}).items():
        with YoutubeDL({**case['options'], 'quiet': True, 'simulate': True}) as ydl:
            page = dict(id='x', title='t', extractor=site, extractor_key='X', webpage_url='https://x.invalid/', duration=60)
            info = ydl.process_ie_result({**page, 'formats': [dict(item) for item in SITES[site]]}, download=False)
        chosen = '+'.join(item['format_id'] for item in info.get('requested_formats') or [info])
        check(f"{case['tag']} on {site}", chosen == wanted, f'chose {chosen}, not {wanted}')
        choices += 1

print(f'{len(cases)} commands and {choices} format choices, yt-dlp {yt_dlp.version.__version__}: {failures} failed')
sys.exit(bool(failures))
