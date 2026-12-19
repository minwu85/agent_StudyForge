import pytest

from app.config import settings
from app.services import password_service as passwords


@pytest.fixture(autouse=True)
def cheap_hashing(monkeypatch):
    """Production uses N=2**17 (128 MiB, about a second per hash on the owner's machine); the tests use a small cost."""
    monkeypatch.setattr(settings, "password_scrypt_n", 2**10)


def test_the_right_password_verifies_and_a_wrong_one_does_not():
    stored = passwords.hash_password("correct horse battery")
    assert passwords.verify_password("correct horse battery", stored)
    assert not passwords.verify_password("correct horse batterx", stored)
    assert not passwords.verify_password("", stored)


def test_the_same_password_hashes_differently_each_time_because_of_the_salt():
    first = passwords.hash_password("same password")
    second = passwords.hash_password("same password")
    assert first != second
    assert passwords.verify_password("same password", first)
    assert passwords.verify_password("same password", second)


def test_the_cost_is_stored_inside_the_hash_and_the_password_is_not():
    stored = passwords.hash_password("hunter2hunter2")
    assert stored.startswith(f"scrypt${settings.password_scrypt_n}${settings.password_scrypt_r}${settings.password_scrypt_p}$")
    assert "hunter2" not in stored


def test_non_ascii_passwords_work():
    stored = passwords.hash_password("pässwörd-密码-🔑")
    assert passwords.verify_password("pässwörd-密码-🔑", stored)
    assert not passwords.verify_password("password-密码-🔑", stored)


@pytest.mark.parametrize(
    "junk",
    ["", "plain", "bcrypt$12$abc", "scrypt$a$b$c$d$e", "scrypt$1$1$1$AA$AA", "scrypt$1024$8$1$!!$!!", "scrypt$1024$8$1$AAAA", "a$b$c$d$e$f"],
)
def test_a_malformed_or_foreign_hash_is_a_wrong_password_not_a_crash(junk):
    assert passwords.verify_password("anything", junk) is False


def test_an_old_hash_is_upgraded_when_the_cost_goes_up_but_not_when_it_goes_down(monkeypatch):
    stored = passwords.hash_password("some password")
    assert passwords.needs_rehash(stored) is False

    monkeypatch.setattr(settings, "password_scrypt_n", 2**11)
    assert passwords.needs_rehash(stored) is True
    assert passwords.verify_password("some password", stored)  # still verifies with the cost it was made with

    monkeypatch.setattr(settings, "password_scrypt_n", 2**9)
    assert passwords.needs_rehash(stored) is False


def test_an_unreadable_hash_needs_rehashing():
    assert passwords.needs_rehash("not a hash") is True


def test_a_new_password_needs_eight_to_128_characters():
    passwords.check_new_password("12345678", "a@b.co")
    passwords.check_new_password("x" * 128, "a@b.co")
    with pytest.raises(passwords.PasswordRejected, match="at least 8"):
        passwords.check_new_password("1234567", "a@b.co")
    with pytest.raises(passwords.PasswordRejected, match="at most 128"):
        passwords.check_new_password("x" * 129, "a@b.co")


def test_a_new_password_cannot_be_the_email_however_it_is_written():
    with pytest.raises(passwords.PasswordRejected, match="email"):
        passwords.check_new_password("Ana@Example.com", "ana@example.com")
    with pytest.raises(passwords.PasswordRejected, match="email"):
        passwords.check_new_password("  ana@example.com ", "ana@example.com")


def test_no_composition_rules_so_a_long_plain_phrase_is_fine():
    passwords.check_new_password("correct horse battery staple", "a@b.co")
