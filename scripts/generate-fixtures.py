#!/usr/bin/env python3
"""Create deterministic, non-personal browser media fixtures and sample assets.

Requires numpy, ffmpeg and ffprobe. All graphics/audio are original generated
shapes, waveforms and colors. No .env, network, paid APIs or external images.
"""

from pathlib import Path
import json
import shutil
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures"
DEMO = ROOT / "public" / "demo"


def run(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def svg(title, width, height, colors, body):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img" aria-label="{title}">
<title>{title}</title><defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="{colors[0]}"/><stop offset="1" stop-color="{colors[1]}"/></linearGradient>
<linearGradient id="land" x2="0" y2="1"><stop stop-color="{colors[2]}"/><stop offset="1" stop-color="{colors[3]}"/></linearGradient>
<filter id="haze"><feGaussianBlur stdDeviation="14"/></filter></defs>
<rect width="{width}" height="{height}" fill="url(#sky)"/>{body}</svg>'''


def create_svgs():
    (DEMO/"desert.svg").write_text(svg("A quiet morning among warm desert dunes", 1600, 1000,
        ["#609dac", "#edcaa5", "#e9ab70", "#b76347"], '''
<circle cx="1190" cy="220" r="96" fill="#ffe5ae" opacity=".88"/>
<ellipse cx="1140" cy="270" rx="220" ry="46" fill="#ffce9d" opacity=".28" filter="url(#haze)"/>
<path d="M0 530 Q200 450 400 520 T800 480 T1200 520 T1600 460 V1000 H0Z" fill="#daaf86"/>
<path d="M0 630 Q320 300 700 650 Q940 790 1260 590 Q1430 500 1600 600 V1000 H0Z" fill="url(#land)"/>
<path d="M0 630 Q320 300 700 650 Q400 550 180 970 H0Z" fill="#f3c38b"/>
<path d="M520 1000 Q990 500 1600 680 V1000Z" fill="#c17d50"/>
<path d="M520 1000 Q990 500 1600 680 Q1090 680 920 1000Z" fill="#e8ac72"/>
<path d="M1180 895 l30 -16 m-19 30 29 -15 m-18 28 27 -14" stroke="#94624b" stroke-width="5" stroke-linecap="round" opacity=".55"/>
<g fill="#34494b"><path d="M260 720 q-10 -24 2 -48 q16 13 11 33 l5 32Z"/><path d="M269 710 q20 -16 21 -3 q0 13 -15 18Z"/></g>'''))
    (DEMO/"mountains.svg").write_text(svg("Alpine peaks reflected in a turquoise lake", 1600, 1000,
        ["#688eae", "#d0ded8", "#75c1bb", "#2a777d"], '''
<circle cx="1240" cy="200" r="76" fill="#f7ecc5"/>
<g fill="#edf1e3" opacity=".65"><ellipse cx="330" cy="210" rx="160" ry="24"/><ellipse cx="460" cy="220" rx="130" ry="18"/></g>
<path d="M0 575 L220 275 L370 435 L650 125 L960 480 L1180 250 L1600 590 V720 H0Z" fill="#6d8798"/>
<path d="M440 368 L650 125 L832 334 L739 300 L675 324 L630 273 L563 350Z" fill="#edf0e5"/>
<path d="M1120 323 L1180 250 L1330 372 L1220 337 L1196 353 L1162 318Z" fill="#e0e8df"/>
<path d="M0 570 L240 420 L425 610 L830 380 L1170 620 L1420 400 L1600 570 V720 H0Z" fill="#395d68"/>
<path d="M0 635 Q600 610 1600 650 V1000 H0Z" fill="url(#land)"/>
<path d="M240 720 L650 945 L1070 710 M640 740 L830 850 L1120 742" fill="none" stroke="#a2d2c6" stroke-width="7" opacity=".28"/>
<path d="M0 1000 V690 Q180 710 340 1000Z" fill="#234d50"/>
<path d="M1600 1000 V665 Q1400 725 1300 1000Z" fill="#31554f"/>
<g fill="#244f51"><path d="M120 620 l-50 115 h100Z"/><path d="M200 660 l-45 100 h90Z"/><path d="M1510 620 l-60 145 h120Z"/></g>
<path d="M875 815 Q920 824 965 815 l-18 18 h-52Z" fill="#c0764d"/><path d="M919 814 v-33" stroke="#e5d5b4" stroke-width="5"/>'''))
    (DEMO/"sunset.svg").write_text(svg("Palm silhouettes beside a coral sunset", 1000, 1400,
        ["#5b6d98", "#efaf9a", "#c99a9c", "#477b8d"], '''
<circle cx="650" cy="570" r="126" fill="#f9cf9c"/>
<path d="M0 710 Q400 680 1000 720 V1400 H0Z" fill="url(#land)"/>
<g stroke="#efd1a8" fill="none" stroke-linecap="round" opacity=".55"><path d="M510 780 h270" stroke-width="8"/><path d="M450 830 h380" stroke-width="6"/><path d="M535 890 h220" stroke-width="5"/><path d="M450 955 h360" stroke-width="7"/></g>
<path d="M0 1210 Q220 1000 520 1180 T1000 1170 V1400 H0Z" fill="#4d6775"/>
<path d="M0 1330 Q370 1140 1000 1290 V1400 H0Z" fill="#314e60"/>
<path d="M170 1280 Q255 700 230 470" stroke="#253e4d" stroke-width="36" fill="none"/>
<g fill="#253e4d"><path d="M230 475 Q80 295 20 490 Q95 425 230 475Z"/><path d="M230 475 Q130 195 330 275 Q225 295 230 475Z"/><path d="M230 475 Q380 220 495 390 Q360 355 230 475Z"/><path d="M230 475 Q510 365 535 590 Q390 460 230 475Z"/><path d="M230 475 Q340 480 315 690 Q280 550 230 475Z"/></g>
<path d="M720 1070 q15 -9 30 0 m40 10 q15 -9 30 0" stroke="#365565" stroke-width="5" fill="none"/>'''))


def polygon_mask(x, y, points):
    mask = np.zeros(np.broadcast_shapes(x.shape, y.shape), bool)
    previous = points[-1]
    for current in points:
        x1,y1=previous; x2,y2=current
        if y1 != y2:
            mask ^= ((y1>y)!=(y2>y)) & (x < (x2-x1)*(y-y1)/(y2-y1)+x1)
        previous = current
    return mask


def create_coast():
    w,h,fps,seconds = 640,360,30,4
    x=np.arange(w)[None,:]; y=np.arange(h)[:,None]
    tgrad=np.clip(y/(h*.61),0,1)[...,None]
    sky=np.array([81,147,174])*(1-tgrad)+np.array([224,224,192])*tgrad
    base=np.broadcast_to(sky,(h,w,3)).copy()
    base[np.broadcast_to(y>200,(h,w))]=[48,133,153]
    sun=(x-470)**2+(y-97)**2<32**2
    base[sun]=[255,226,162]
    cliffs=polygon_mask(x,y,[(0,160),(72,145),(122,220),(205,251),(248,360),(0,360)])
    base[cliffs]=[49,84,78]
    sand=polygon_mask(x,y,[(0,285),(115,260),(184,282),(345,360),(0,360)])
    base[sand]=[221,190,137]
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{w}x{h}","-r",str(fps),"-i","-","-f","lavfi","-i","sine=frequency=440:sample_rate=48000:duration=4","-c:v","libx264","-preset","fast","-crf","23","-pix_fmt","yuv420p","-c:a","aac","-b:a","96k","-shortest","-movflags","+faststart","-metadata","creation_time=2026-06-03T12:00:00Z",str(FIXTURES/"coast.mp4")]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for frame in range(fps*seconds):
            canvas=base.copy()
            for row,phase in [(230,.0),(266,1.2),(312,2.7),(343,.8)]:
                wave_y=row+2*np.sin(x/47+frame/17+phase)
                line=(abs(y-wave_y)<.7) & ~cliffs & ~sand
                canvas[line]=[139,194,194]
            # A small sailboat travels slowly, making this genuinely moving footage.
            bx=411+frame*.25
            boat=polygon_mask(x,y,[(bx-15,239),(bx+16,239),(bx+9,245),(bx-8,245)])
            sail=polygon_mask(x,y,[(bx,214),(bx,236),(bx+13,236)])
            canvas[boat]=[49,75,85]; canvas[sail]=[246,237,204]
            proc.stdin.write(np.clip(canvas,0,255).astype(np.uint8).tobytes())
    finally:
        proc.stdin.close()
    if proc.wait()!=0:
        raise RuntimeError("Coast fixture encoding failed")
    shutil.copyfile(FIXTURES/"coast.mp4",DEMO/"coast.mp4")


def measure(path):
    data=json.loads(subprocess.check_output(["ffprobe","-v","quiet","-show_streams","-show_format","-of","json",str(path)],text=True))
    video=next(s for s in data['streams'] if s['codec_type']=='video')
    rotations=[side.get('rotation',0) for side in video.get('side_data_list',[]) if 'rotation' in side]
    pts=json.loads(subprocess.check_output(["ffprobe","-v","quiet","-select_streams","v:0","-show_frames","-show_entries","frame=best_effort_timestamp_time","-of","json",str(path)],text=True))
    times=[float(f['best_effort_timestamp_time']) for f in pts['frames']]
    deltas=sorted(set(round(b-a,4) for a,b in zip(times,times[1:])))
    return dict(file=path.name,width=video['width'],height=video['height'],duration=float(data['format']['duration']),rotation=rotations[0] if rotations else 0,hasAudio=any(s['codec_type']=='audio' for s in data['streams']),codec=video['codec_name'],frameRate=video['r_frame_rate'],averageFrameRate=video['avg_frame_rate'],frameIntervals=deltas)


def main():
    FIXTURES.mkdir(parents=True,exist_ok=True); DEMO.mkdir(parents=True,exist_ok=True)
    marker="color=c=0x203348:s=320x180:r=30:d=4,drawbox=x=0:y=0:w=80:h=60:color=0xe74646:t=fill,drawbox=x=240:y=0:w=80:h=60:color=0x387bdc:t=fill,drawbox=x=0:y=120:w=80:h=60:color=0x34b876:t=fill,drawbox=x=240:y=120:w=80:h=60:color=0xf5d65c:t=fill,drawbox=x=156:y=20:w=8:h=140:color=white:t=fill,drawbox=x=50:y=86:w=220:h=8:color=white:t=fill"
    encode=["-c:v","libx264","-preset","fast","-crf","20","-pix_fmt","yuv420p","-movflags","+faststart"]
    run("-f","lavfi","-i",marker,"-f","lavfi","-i","sine=frequency=440:sample_rate=48000:duration=4",*encode,"-c:a","aac","-b:a","96k","-shortest","-metadata","creation_time=2026-06-01T09:00:00Z",str(FIXTURES/"landscape-audio.mp4"))
    run("-display_rotation","90","-i",str(FIXTURES/"landscape-audio.mp4"),"-c","copy","-movflags","+faststart",str(FIXTURES/"portrait-rotation.mp4"))
    run("-f","lavfi","-i",marker,*encode,"-an","-metadata","creation_time=2026-06-02T09:00:00Z",str(FIXTURES/"silent.mp4"))
    run("-f","lavfi","-i","testsrc2=size=320x180:rate=30:duration=4","-vf","select='if(lt(t,2),not(mod(n,3)),1)'","-fps_mode","vfr",*encode,"-an","-metadata","creation_time=2026-06-03T09:00:00Z",str(FIXTURES/"variable-frame-rate.mp4"))
    create_svgs(); create_coast()
    manifest=[measure(p) for p in sorted(FIXTURES.glob('*.mp4'))]
    (FIXTURES/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    print(json.dumps(manifest,indent=2))


if __name__=="__main__":
    main()
