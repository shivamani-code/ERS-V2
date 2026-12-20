package com.example.myapplication

import android.content.Intent
import com.google.firebase.auth.FirebaseAuth
import android.os.Bundle
import android.view.View
import android.widget.ProgressBar
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText

class RegistrationActivity : AppCompatActivity() {

    private lateinit var etName: TextInputEditText
    private lateinit var etPhone: TextInputEditText
    private lateinit var btnRegister: MaterialButton
    private lateinit var pbLoading: ProgressBar
    private lateinit var prefs: PrefsHelper

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_registration)

        prefs = PrefsHelper(this)

        etName = findViewById(R.id.etName)
        etPhone = findViewById(R.id.etPhone)
        btnRegister = findViewById(R.id.btnRegister)
        pbLoading = findViewById(R.id.pbLoading)

        btnRegister.setOnClickListener {
            val name = etName.text.toString().trim()
            val phone = etPhone.text.toString().trim()

            if (name.isEmpty() || phone.isEmpty()) {
                Toast.makeText(this, "Please fill all fields", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }

            val compact = phone.filterNot { it.isWhitespace() || it in "()-" }
            val number = if (compact.matches(Regex("[0-9]{10}"))) "+91$compact" else compact
            if (!number.matches(Regex("[+][1-9][0-9]{7,14}")) || name.length > 100) {
                fail("Use a name up to 100 characters and a valid phone number with country code.")
                return@setOnClickListener
            }
            etPhone.setText(number)
            setLoading(true)
            FirebaseAuth.getInstance().signInAnonymously().addOnCompleteListener { result ->
                if (isFinishing || isDestroyed) return@addOnCompleteListener
                val user = if (result.isSuccessful) result.result.user else null
                if (user == null || !user.isAnonymous) {
                    fail("Could not start registration. Check your connection and retry.")
                } else {
                    performRegistration(name, number, user.uid)
                }
            }
        }
    }

    private fun fail(message: String) {
        setLoading(false)
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    }

    private fun performRegistration(name: String, phone: String, userId: String) {
        val deviceToken = if (com.google.firebase.FirebaseApp.getInstance().options.projectId == "demo-ers-no-otp") prefs.generateUniqueId() else userId
        FirestoreHelper.registerUser(
            userId = userId,
            token = deviceToken,
            name = name,
            phone = phone,
            onSuccess = { savedName, savedToken ->
                prefs.saveUser(userId, savedToken, savedName, phone)
                if (isFinishing || isDestroyed) return@registerUser
                setLoading(false)
                Toast.makeText(this, "Registration Successful", Toast.LENGTH_SHORT).show()
                startActivity(Intent(this, DashboardActivity::class.java))
                finish()
            },
            onFailure = {
                fail("Could not save your registration. Check the connection and Firebase access.")
            }
        )
    }

    private fun setLoading(loading: Boolean) {
        pbLoading.visibility = if (loading) View.VISIBLE else View.GONE
        btnRegister.isEnabled = !loading
        etName.isEnabled = !loading
        etPhone.isEnabled = !loading
    }
}
