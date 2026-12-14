# writes launch/video/index.html: the v3 cut (hook, history, how it was rebuilt, montage, loss, poster)
import json
A = 'launch/video/assets'
pts = json.load(open(f'{A}/rebuild/points.json')); bx = pts['box']
inbox = [p for p in pts['points'] if bx[0] + 10 < p['x'] < bx[2] - 10 and bx[1] + 10 < p['y'] < bx[3] - 10]
plates = json.load(open(f'{A}/plates/plates.json'))
# pofa plate shown cover-fit on 1920x1080
b4 = plates['n04']['box']; pw, ph = b4[2] - b4[0], b4[3] - b4[1]; k = max(1920 / pw, 1080 / ph); ox, oy = (1920 - pw * k) / 2, (1080 - ph * k) / 2
samples = [{'hex': s['hex'], 'x': ox + (s['region'][0] - b4[0]) * k, 'y': oy + (s['region'][1] - b4[1]) * k,
            'w': (s['region'][2] - s['region'][0]) * k, 'h': (s['region'][3] - s['region'][1]) * k} for s in plates['n04']['samples']]
PAGE_W = 1500; PS = PAGE_W / 2436; LINE = (129, 1946, 1321, 1982)
page_top = 560 - LINE[1] * PS; page_left = (1920 - PAGE_W) / 2

clips = []  # (id, start, dur, html)
def vid(cid, src, start, dur, off, extra=''):
    clips.append(f'<video id="{cid}" class="clip" src="assets/shots/{src}.mp4" data-start="{start}" data-duration="{dur}" data-media-start="{off}" data-track-index="0" muted playsinline{extra}></video>')
lines = []  # (id, start, dur, text)
def line(lid, start, dur, text, cls='line'):
    lines.append(f'<div id="{lid}" class="clip {cls}" data-start="{start}" data-duration="{dur}" data-track-index="3"><span>{text}</span></div>')

# 1 hook 0-3
vid('v-rise', 'rise', 0, 3.0, 0.1)
line('l-sf', 1.9, 1.1, 'San Francisco, 1915', 'line small')
# 2 history 3-11
HIST = [('n07', "Nine years after the 1906 earthquake, a fair for the Panama Canal."),
        ('n08', 'Open February 20 to December 4, 1915.'),
        ('n06', 'Nearly 19 million visitors.'),
        ('n09', 'A 435-foot tower covered in 102,000 glass jewels.')]
hist = []
HD = [2.6, 1.8, 1.6, 2.0]; HS = [3.0, 5.6, 7.4, 9.0]
for i, (pg, txt) in enumerate(HIST):
    s, d = HS[i], HD[i]
    hist.append(f'<div id="h-{pg}" class="clip scene" data-start="{s}" data-duration="{d}" data-track-index="1"><img id="hi-{pg}" class="fill" src="assets/plates/{pg}.jpg" alt="1915 colortype plate {pg}" /></div>')
    line(f'l-{pg}', s + 0.1, d - 0.1, txt)
# 3 rebuild 11-20
pdots = ''.join(f'<div class="pt" style="left:{p["x"]-9}px;top:{p["y"]-9}px"></div>' for p in inbox)
sw = ''.join(f'<div class="box" style="left:{s["x"]:.0f}px;top:{s["y"]:.0f}px;width:{max(s["w"],14):.0f}px;height:{s["h"]:.0f}px"></div>' for s in samples)
chips = ''.join(f'<div class="chip" style="background:{s["hex"]}"></div>' for s in samples)
rebuild = f'''
      <div id="r-map" class="clip scene" data-start="11" data-duration="2.2" data-track-index="1" style="background:#f3eee2">
        <img class="fill" src="assets/rebuild/streets.jpg" alt="today's marina streets" />
        <img id="map1915" class="fill" src="assets/rebuild/map1915.png" alt="1915 USGS exposition map, warped onto today's streets" />
        <div id="pts">{pdots}</div>
      </div>
      <div id="r-page" class="clip scene" data-start="13.2" data-duration="1.4" data-track-index="1" style="background:#e9e1cc">
        <div id="page" style="left:{page_left:.0f}px;top:{page_top:.0f}px;width:{PAGE_W}px">
          <img src="assets/rebuild/macomber-p.jpg" alt="Macomber, The Jewel City (1915), p. 197" style="width:{PAGE_W}px" />
          <div id="hl" style="left:{LINE[0]*PS - 8:.0f}px;top:{LINE[1]*PS - 6:.0f}px;width:{(LINE[2]-LINE[0])*PS + 16:.0f}px;height:{(LINE[3]-LINE[1])*PS + 12:.0f}px"></div>
        </div>
      </div>
      <div id="r-tower" class="clip scene" data-start="14.6" data-duration="1.2" data-track-index="2">
        <img class="fill" src="assets/rebuild/tower-full.jpg" alt="our tower of jewels render" />
        <div class="dim"></div>
        <div id="tcol" class="fill"><img class="fill" src="assets/rebuild/tower-full.jpg" alt="" /></div>
        <div id="tedge"></div>
      </div>
      <div id="r-color" class="clip scene" data-start="15.8" data-duration="2.0" data-track-index="1">
        <img class="fill" src="assets/plates/n04.jpg" alt="1915 colortype plate, palace of fine arts" />
        <div id="boxes">{sw}</div>
        <div id="chips">{chips}</div>
      </div>
      <div id="r-pofa" class="clip scene" data-start="17.0" data-duration="0.8" data-track-index="2">
        <img class="fill" src="assets/rebuild/pofa-render.jpg" alt="our palace of fine arts render" />
      </div>
      <div id="r-ref" class="clip scene" data-start="17.8" data-duration="2.2" data-track-index="1" style="background:#0a0806">
        <img id="ref-a" class="panel" src="assets/plates/n03.jpg" alt="1915 colortype, tower of jewels" style="left:20px" />
        <img id="ref-b" class="panel" src="assets/rebuild/tower-day-render.jpg" alt="our render, same view" style="left:970px" />
      </div>'''
line('l-map', 11.1, 2.1, "The 1915 map, pinned to today's streets.", 'line dark')
line('l-page', 13.25, 1.35, '<i>The Jewel City</i>, 1915, p. 197', 'line dark pill')
line('l-ft', 14.6, 1.2, 'Tower of Jewels: <b id="ft">0</b> ft')
line('l-color', 15.95, 1.85, 'Colors sampled from the 1915 plates.')
line('l-ref', 17.9, 2.1, '1915 reference', 'line tag')
# 4 montage 20-31
t = 20.0
for cid, d, off in [('ford', 1.5, 0.5), ('arch', 1.3, 0.6), ('crowd', 1.3, 0.5), ('band', 1.2, 0.6), ('flight', 2.3, 0.6), ('night', 1.7, 0.5), ('smith', 1.7, 0.3)]:
    vid(f'v-{cid}', cid, round(t, 2), d, off); t += d
# 5 loss 31-35
vid('v-morph', 'morph', 31.0, 2.3, 0.4)
vid('v-end', 'end', 33.3, 2.3, 1.3)
line('l-stands', 33.35, 2.0, 'One building still stands.')
# 6 poster 35-38 (crossfades in over the last 0.6 s of the end shot)
poster = '<div id="p-art" class="clip scene" data-start="35" data-duration="3" data-track-index="2"><img id="p-img" class="fill" src="assets/poster-1915-16x9.jpg" alt="The Jewel City, San Francisco 1915" /></div>'

html = f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {{ --ground: #0a0806; --ink: #f6efe2; --font-display: "EB Garamond", serif; }}
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: var(--ground); }}
      #root {{ width: 100%; height: 100%; position: relative; font-family: var(--font-display); }}
      video.clip {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }}
      .scene {{ position: absolute; inset: 0; overflow: hidden; }}
      .fill {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }}
      .line {{ position: absolute; left: 96px; bottom: 84px; z-index: 10; max-width: 1500px; }}
      .line::before {{ content: ''; position: absolute; left: -140px; right: -160px; top: -70px; bottom: -60px; z-index: -1; background: radial-gradient(closest-side, rgba(10,8,6,.55), rgba(10,8,6,0)); }}
      .line.dark::before, .line.tag::before {{ display: none; }}
            .line.dark span {{ color: #1d1712; text-shadow: 0 0 18px rgba(255,250,240,.9), 0 0 4px rgba(255,250,240,.9); }}
      .line.pill span {{ background: #f1e9d4; padding: 6px 22px 10px; border-radius: 6px; box-shadow: 0 10px 30px rgba(0,0,0,.25); text-shadow: none; }}
      .line span {{ color: var(--ink); font-size: 48px; line-height: 1.15; text-shadow: 0 2px 16px rgba(0,0,0,.7), 0 0 2px rgba(0,0,0,.5); }}
      .line.small span {{ font-size: 34px; letter-spacing: .04em; }}
      .line.tag {{ left: 20px; top: 196px; bottom: auto; }}
      .line.tag span {{ font-size: 32px; letter-spacing: .06em; }}
      .line b {{ font-weight: 500; font-variant-numeric: tabular-nums; }}
      #pts {{ position: absolute; inset: 0; }}
      .pt {{ position: absolute; width: 18px; height: 18px; border-radius: 50%; border: 3px solid #c0392b; background: rgba(255,255,255,.6); }}
      #page {{ position: absolute; box-shadow: 0 30px 80px rgba(0,0,0,.35); }}
      #page img {{ display: block; }}
      #hl {{ position: absolute; background: rgba(255, 196, 0, .42); transform-origin: left center; mix-blend-mode: multiply; }}
      .dim {{ position: absolute; inset: 0; background: rgba(8, 6, 4, .62); }}
      #tcol {{ clip-path: inset(935px 830px 145px 830px); }}
      #tedge {{ position: absolute; left: 810px; width: 300px; height: 2px; top: 0; background: #ffd27a; box-shadow: 0 0 14px #ffb84a; }}
      #boxes .box {{ position: absolute; border: 3px solid #fff; box-shadow: 0 0 0 2px rgba(0,0,0,.35); }}
      #chips {{ position: absolute; right: 96px; bottom: 84px; display: flex; gap: 14px; }}
      .chip {{ width: 104px; height: 104px; border-radius: 6px; border: 3px solid rgba(255,255,255,.9); box-shadow: 0 8px 24px rgba(0,0,0,.4); }}
      .panel {{ position: absolute; top: 246px; width: 930px; height: 597px; object-fit: cover; }}
    </style>
  </head>
  <body>
    <!-- jewel city launch reel v3. every 3d shot is a frame-stepped render of the live site (launch/render.mjs);
         plates are the 1915 colortypes; map + page come from data/ (georef fit, macomber scan). -->
    <div id="root" data-composition-id="main" data-start="0" data-duration="38" data-width="1920" data-height="1080">
      {''.join(chr(10) + '      ' + c for c in clips)}
      {''.join(chr(10) + '      ' + h for h in hist)}
      {rebuild}
      {poster}
      {''.join(chr(10) + '      ' + l for l in lines)}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      const tl = gsap.timeline({{ paused: true }});
      // history: slow push on each plate
      {''.join(f'tl.fromTo("#hi-{pg}", {{ scale: 1.0 }}, {{ scale: 1.07, duration: {HD[i]}, ease: "none" }}, {HS[i]});' for i, (pg, _) in enumerate(HIST))}
      // map slides in loose, then snaps onto the streets; control points land after
      tl.fromTo("#map1915", {{ x: 260, y: -150, rotation: -7, scale: 1.16, opacity: 0 }}, {{ opacity: 0.92, duration: 0.25, ease: "power1.out" }}, 11);
      tl.to("#map1915", {{ x: 0, y: 0, rotation: 0, scale: 1, duration: 1.05, ease: "power3.inOut" }}, 11.15);
      tl.to("#map1915", {{ opacity: 0.66, duration: 0.4, ease: "power1.out" }}, 12.3);
      tl.fromTo("#pts .pt", {{ scale: 0, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.18, ease: "back.out(2.5)", stagger: 0.03 }}, 12.3);
      // the book: a slow push, the height line gets marked
      tl.fromTo("#page", {{ scale: 1.0, transformOrigin: "40% 52%" }}, {{ scale: 1.08, duration: 1.4, ease: "none" }}, 13.2);
      tl.fromTo("#hl", {{ scaleX: 0 }}, {{ scaleX: 1, duration: 0.4, ease: "power2.out" }}, 13.5);
      // the tower comes up to the book's number
      tl.fromTo("#tcol", {{ clipPath: "inset(935px 830px 145px 830px)" }}, {{ clipPath: "inset(196px 830px 145px 830px)", duration: 0.95, ease: "power2.inOut" }}, 14.6);
      tl.fromTo("#tedge", {{ y: 935, opacity: 1 }}, {{ y: 196, duration: 0.95, ease: "power2.inOut" }}, 14.6);
      tl.to("#tedge", {{ opacity: 0, duration: 0.2 }}, 15.6);
      const ft = {{ v: 0 }};
      tl.fromTo(ft, {{ v: 0 }}, {{ v: 435, duration: 0.95, ease: "power2.inOut", onUpdate: () => {{ const el = document.getElementById("ft"); if (el) el.textContent = Math.round(ft.v); }} }}, 14.6);
      // colors: sample boxes, then the swatches, then our palace in those colors
      tl.fromTo("#boxes .box", {{ opacity: 0, scale: 1.3 }}, {{ opacity: 1, scale: 1, duration: 0.2, stagger: 0.08, ease: "power2.out" }}, 16.0);
      tl.fromTo("#chips .chip", {{ y: 40, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.22, stagger: 0.08, ease: "power3.out" }}, 16.35);
      tl.fromTo("#r-pofa", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.3, ease: "power1.inOut" }}, 17.0);
      // poster: simple crossfade over the end shot, then hold
      tl.fromTo("#p-art", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.6, ease: "power1.inOut" }}, 35);
      tl.fromTo("#p-img", {{ scale: 1.04 }}, {{ scale: 1.0, duration: 3, ease: "power1.out" }}, 35);
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
'''
open('launch/video/index.html', 'w').write(html)
print('ok', len(inbox), 'points in map')
