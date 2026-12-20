package com.example.myapplication


import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore


object FirestoreHelper {

    private val db = FirebaseFirestore.getInstance()

    fun registerUser(
        userId: String,
        token: String,
        name: String,
        phone: String,
        onSuccess: (String, String) -> Unit,
        onFailure: (Exception) -> Unit
    ) {
        val user = hashMapOf(
            "user_id" to userId,
            "name" to name,
            "phone" to phone,
            "device_token" to token,
            "created_at" to FieldValue.serverTimestamp(),
            "last_location" to null,
            "location_sharing" to false
        )

        val ref = db.collection("users").document(userId)
        db.runTransaction { transaction ->
            val existing = transaction.get(ref)
            if (existing.exists()) {
                check(existing.getString("phone") == phone)
                requireNotNull(existing.getString("name")) to requireNotNull(existing.getString("device_token"))
            } else {
                transaction.set(ref, user)
                name to token
            }
        }.addOnSuccessListener { (savedName, savedToken) ->
            onSuccess(savedName, savedToken)
        }.addOnFailureListener(onFailure)
    }
    fun uploadLocation(
        userId: String, lat: Double, lng: Double, accuracy: Float, triggerId: String?,
        active: () -> Boolean, onSuccess: () -> Unit, onFailure: (Exception) -> Unit
    ) {
        val user = db.collection("users").document(userId)
        val record = user.collection("private_locations").document()
        val point = mapOf("lat" to lat, "lng" to lng, "accuracy" to accuracy.toDouble(),
            "time" to FieldValue.serverTimestamp(), "trigger_id" to triggerId)
        db.runTransaction { tx ->
            check(active())
            if (triggerId != null) {
                val request = db.collection("app_triggers").document(triggerId)
                val snapshot = tx.get(request)
                check(snapshot.getString("device_token") == userId &&
                    snapshot.getString("action") == "SEND_LOCATION" && snapshot.getString("status") == "pending")
                tx.update(request, "status", "completed")
            }
            check(active())
            tx.set(record, point)
            tx.update(user, "last_location", point)
            true
        }.addOnSuccessListener { onSuccess() }.addOnFailureListener(onFailure)
    }
}
