import json, os
import pandas as pd
import llm
from detect import load_events, NOTES_AZ

SYSTEM = """ΦΟΥΡΝΟΣ = soba (kiln); ΒΑΓΟΝΙ(Α) = soba vaqonu/vaqonları; ΜΕΤΑΦΟΡΕΑΣ = konveyer;
ΞΗΡΑΝΤΗΡΙΟ = qurutma kamerası (dryer); ΚΟΠΤΙΚΟ = kəsici (cutter); ΣΥΡΜΑ = məftil;
ΒΑΛΒΙΔΑ = klapan; ΑΙΣΘΗΤΗΡΑΣ/ΜΑΤΙ = sensor ("göz"); ΩΘΗΤΗΡΑΣ = itələyici;
ΠΡΕΣΑ = ekstruder pres; ΑΝΕΛΚΥΣΤΗΡΑΣ = hidravlik lift; ΑΛΥΣΙΔΑ = zəncir;
ΤΟΥΒΛΟ/ΤΟΥΒΛΑ = kərpic/kərpiclər; ΤΕΛΑΡΟ/ΤΕΛΑΡΑ = rəf/rəflər (kərpic daşıyan rəf, "RACKS");
ΚΑΡΕΛΙ/ΚΑΡΕΛΙΝΟ = diyircək (roller); ΡΑΓΙΕΣ = relslər; ΤΡΟΧΟΣ/ΤΡΟΧΟΙ = təkər/təkərlər;
ΕΠΕΣΕ/ΕΠΕΣΑΝ = düşdü/düşdülər; ΧΤΥΠΗΣΑΝ = dəydilər; ΠΑΝΩ = üstə/yuxarıda; ΑΝΑΜΟΝΗ = gözləmə;
ΡΥΘΜΙΣΗ = tənzimləmə; ΠΕΝΣΕΣ = kəlbətinlər (qısqaclar); ΣΥΝΑΓΕΡΜΟΣ/ΑΛΑΡΜ = siqnal/alarm;
ΓΛΙΣΤΡΑΕΙ = sürüşür; ΒΛΑΒΗ = nasazlıq; ΑΛΛΑΓΗ = dəyişdirmə; ΣΠΑΣΙΜΟ = qırılma

Sən kərpic zavodu üzrə texniki tərcüməçisən. Operator qeydlərini (yunan və ya ingilis dilində) qısa, dəqiq Azərbaycan dilinə çevir. İzah əlavə etmə, uydurma etmə. Hər yunan sözünü tərcümə et; yunan hərfi cavabda qalmasın (lüğətdə olmayan termin üçün mənaca ən yaxın Azərbaycan sözünü seç).
Cavabı JSON olaraq ver: {"items":[{"note":"...","note_az":"..."}]} (note = verilən orijinal mətn, dəyişdirmədən)."""
BATCH = 20

notes = sorted(n for n in load_events().note.unique() if n)
done = pd.read_csv(NOTES_AZ, encoding="utf-8-sig", dtype=str) if os.path.exists(NOTES_AZ) else pd.DataFrame(columns=["note", "note_az"])
done = done.dropna()
todo = [n for n in notes if n not in set(done.note)]
rows = [done]
for i in range(0, len(todo), BATCH):
    batch = todo[i:i + BATCH]
    try:
        msg = llm.chat([{"role": "system", "content": SYSTEM},
                        {"role": "user", "content": json.dumps(batch, ensure_ascii=False)}],
                       response_format={"type": "json_object"}, timeout=90)
        items = json.loads(msg["content"])["items"]
    except (llm.LLMError, ValueError, KeyError) as e:
        print(f"batch {i // BATCH} failed: {type(e).__name__}")
        continue
    ok = [x for x in items if x.get("note") in batch and x.get("note_az")]
    rows.append(pd.DataFrame(ok, columns=["note", "note_az"]))
    print(f"batch {i // BATCH}: {len(ok)}/{len(batch)}")
out = pd.concat(rows).drop_duplicates("note")
out.to_csv(NOTES_AZ, index=False, encoding="utf-8-sig")
print(len(out), "of", len(notes))
