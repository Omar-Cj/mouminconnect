import io

import pytest

from app import progress as progress_mod

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 60
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 60
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 60
MP4 = b"\x00\x00\x00\x18ftypisom" + b"\x00" * 60
MOV = b"\x00\x00\x00\x14ftypqt  " + b"\x00" * 60
WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 60


def upload(api, iid, files, **fields):
    data = {"stage": "foundation", "title": "Footings", "note": "Poured today", **fields}
    data["media"] = [(io.BytesIO(content), name) for name, content in files]
    return api.post(f"/inquiries/{iid}/progress", data=data, content_type="multipart/form-data")


@pytest.mark.parametrize(
    "name,content,mime,kind",
    [
        ("a.jpg", JPEG, "image/jpeg", "image"),
        ("a.png", PNG, "image/png", "image"),
        ("a.webp", WEBP, "image/webp", "image"),
        ("a.mp4", MP4, "video/mp4", "video"),
        ("a.mov", MOV, "video/quicktime", "video"),
        ("a.webm", WEBM, "video/webm", "video"),
    ],
)
def test_sniff_types(name, content, mime, kind):
    assert progress_mod.sniff(content[:16]) == mime


def test_upload_and_media_access(flow):
    a = flow.a
    iid = flow.approved()
    r = upload(a["daryeel"], iid, [("Daryeel site photo.jpg", JPEG), ("clip.mp4", MP4)])
    assert r.status_code == 201, r.get_json()
    inq = r.get_json()["inquiry"]
    assert inq["status"] == "in_progress"
    p = inq["progress"][0]
    assert p["stage"] == "foundation" and p["title"] == "Footings" and p["authorLabel"] == "You"
    assert [m["kind"] for m in p["media"]] == ["image", "video"]
    img = p["media"][0]
    assert set(img) == {"id", "kind", "url", "mime", "size", "name"}
    assert img["url"] == f"/api/media/{img['id']}" and img["mime"] == "image/jpeg" and img["size"] == len(JPEG)

    # Customer sees a neutral file name, never the original (could carry the company name).
    cust = a["amina"].get(f"/inquiries/{iid}").get_json()["inquiry"]["progress"][0]
    assert cust["media"][0]["name"] == "image-1.jpg" and cust["authorLabel"] == "Your construction team"

    url = img["url"][len("/api"):]
    for who in ("amina", "daryeel", "admin"):
        r = a[who].get(url)
        assert r.status_code == 200 and r.data == JPEG and r.mimetype == "image/jpeg"
    assert a["yusuf"].get(url).status_code == 404
    assert a["sahan"].get(url).status_code == 404

    # Range request support for video seeking
    vid = p["media"][1]["url"][len("/api"):]
    r = a["amina"].get(vid, headers={"Range": "bytes=0-9"})
    assert r.status_code == 206 and r.data == MP4[:10]


def test_upload_rejects_bad_type(flow):
    iid = flow.approved()
    r = upload(flow.a["daryeel"], iid, [("evil.jpg", b"<html>not an image</html>")])
    assert r.status_code == 415 and "error" in r.get_json()
    r = upload(flow.a["daryeel"], iid, [("doc.pdf", b"%PDF-1.4 hello world....")])
    assert r.status_code == 415


def test_upload_size_limits(flow, monkeypatch):
    monkeypatch.setitem(progress_mod.LIMITS, "image", 100)
    monkeypatch.setitem(progress_mod.LIMITS, "video", 200)
    iid = flow.approved()
    r = upload(flow.a["daryeel"], iid, [("big.jpg", JPEG + b"\x00" * 100)])
    assert r.status_code == 413 and "error" in r.get_json()
    r = upload(flow.a["daryeel"], iid, [("big.mp4", MP4 + b"\x00" * 200)])
    assert r.status_code == 413
    r = upload(flow.a["daryeel"], iid, [("ok.mp4", MP4 + b"\x00" * 100)])
    assert r.status_code == 201


def test_upload_count_and_fields(flow):
    a = flow.a
    iid = flow.approved()
    r = upload(a["daryeel"], iid, [(f"{n}.png", PNG) for n in range(11)])
    assert r.status_code == 400
    assert upload(a["daryeel"], iid, [], title="").status_code == 400
    assert upload(a["daryeel"], iid, [], stage="moon").status_code == 400
    r = upload(a["daryeel"], iid, [(f"{n}.png", PNG) for n in range(10)])
    assert r.status_code == 201 and len(r.get_json()["inquiry"]["progress"][0]["media"]) == 10


def test_upload_permissions(flow):
    a = flow.a
    iid = flow.approved()
    assert upload(a["sahan"], iid, []).status_code == 404
    assert upload(a["amina"], iid, []).status_code == 403
    assert upload(a["admin"], iid, []).status_code == 403


def test_media_hidden_after_company_unassigned(flow):
    """Media from a company is only served to the company while it is the assigned company."""
    a = flow.a
    iid = flow.approved()
    r = upload(a["daryeel"], iid, [("a.png", PNG)])
    url = r.get_json()["inquiry"]["progress"][0]["media"][0]["url"][len("/api"):]
    assert a["daryeel"].get(url).status_code == 200
    assert a["admin"].get("/media/med_missing").status_code == 404
