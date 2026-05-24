from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.backends import default_backend

# =========================
# KEY GENERATION
# =========================
private_key = rsa.generate_private_key(
    public_exponent=65537,
    key_size=2048,
    backend=default_backend()
)

public_key = private_key.public_key()

# Print Public Key
pem_public = public_key.public_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PublicFormat.SubjectPublicKeyInfo
)

print("🔑 Public Key:\n", pem_public.decode())


# =========================
# SENDER SIDE
# =========================
message = b"Hello this is a small message"
print("\n📩 Original Message:", message)

# Step 1: Hash the message
digest = hashes.Hash(hashes.SHA256(), backend=default_backend())
digest.update(message)
message_hash = digest.finalize()

print("\n🔐 Hash of Original Message:", message_hash.hex())

# Step 2: Create Digital Signature (encrypt hash)
signature = private_key.sign(
    message,
    padding.PKCS1v15(),
    hashes.SHA256()
)

print("\n✍️ Digital Signature:", signature.hex())


# =========================
# RECEIVER SIDE
# =========================
received_message = message
received_signature = signature

print("\n📥 Received Message:", received_message)

# Step 3: Hash received message
digest2 = hashes.Hash(hashes.SHA256(), backend=default_backend())
digest2.update(received_message)
received_hash = digest2.finalize()

print("\n🔐 Hash of Received Message:", received_hash.hex())


# Step 4: Decrypt Signature (get original hash)
decrypted_hash = public_key.verify(
    received_signature,
    received_message,
    padding.PKCS1v15(),
    hashes.SHA256()
)

# NOTE: verify() doesn't return hash, it just checks validity

try:
    public_key.verify(
        received_signature,
        received_message,
        padding.PKCS1v15(),
        hashes.SHA256()
    )
    print("\n🔓 Decrypted Signature Hash: (internally verified)")
    print("✅ Signature is VALID")
except:
    print("\n❌ Signature INVALID")


# Manual comparison display
print("\n🔍 Comparison:")
print("Original Hash  :", message_hash.hex())
print("Received Hash  :", received_hash.hex())

if message_hash == received_hash:
    print("✅ Message Integrity VERIFIED")
else:
    print("❌ Message Tampered")