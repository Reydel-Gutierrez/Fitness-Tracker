from app.main import static_file


def test_static_file_stays_inside_root(tmp_path):
    root = tmp_path / "static"
    root.mkdir()
    (root / "icon.png").write_text("ok")
    secret = tmp_path / "fitness.db"
    secret.write_text("secret")

    assert static_file(root, "icon.png") == (root / "icon.png").resolve()
    for path in ("", "../fitness.db", "x/../../fitness.db", str(secret), "missing.png", "a\x00b"):
        assert static_file(root, path) is None
