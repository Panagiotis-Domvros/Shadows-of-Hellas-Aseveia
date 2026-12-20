from pathlib import Path
import base64,json,re,subprocess
root=Path(__file__).resolve().parent
def build(folder, shared, dest):
    template=(shared/"template.html").read_text().replace("__GUIDE_CSS__",(shared/"guide.css").read_text())
    css=(shared/"style.css").read_text()
    engine=(shared/"engine.js").read_text()+"\n"+(shared/"guide.js").read_text()
    data=(folder/"data.js").read_text()
    chapters=(folder/"chapters.js").read_text()
    parsed=json.loads(subprocess.check_output(["node","-e",data+"\n"+chapters+"\nconsole.log(JSON.stringify({GAME,CHAPTERS}));"],text=True))
    cfg=parsed["GAME"]
    images={p.stem:"data:image/webp;base64,"+base64.b64encode(p.read_bytes()).decode() for p in sorted(folder.glob("*.webp"))}
    assert set(images)=={s["asset"] for c in parsed["CHAPTERS"] for s in c["scenes"]}
    theme=":root{"+''.join(f"--{k}:{v};" for k,v in cfg["palette"].items())+"}"
    replacements={"INK":cfg["palette"]["ink"],"THEME":theme,"CSS":css,"NAME":cfg["name"],"SUBTITLE":cfg["subtitle"],"SETTING":cfg["setting"],"TAGLINE":cfg["tagline"],"CHAPTER":cfg["chapter"],"PUZZLE":cfg["puzzle"]["title"],"DATA":data,"CHAPTERS":chapters,"ENGINE":engine,"ASSETS":"const ASSETS="+json.dumps(images)+";"}
    out=re.sub(r"__([A-Z]+)__",lambda m:replacements[m[1]],template)
    dest.write_text(out)
    print(dest,dest.stat().st_size)
if (root/"data.js").exists():
    build(root,root,root.parent/"index.html")
else:
    for key in ["asebeia","miasma"]:
        build(root.parent/(key+"_full"),root,root.parent/(key.upper()+"_Plires_Paichnidi.html"))
