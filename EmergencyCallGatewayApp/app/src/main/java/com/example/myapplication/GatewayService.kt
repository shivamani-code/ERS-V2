package com.example.myapplication

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.telecom.Call
import android.telecom.CallScreeningService
import android.util.Base64
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.ers.shared.ApiFailure
import org.ers.shared.ErsClient
import org.json.JSONObject
import java.io.IOException
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal fun operatorKey() = if (BuildConfig.BUILD_TYPE == "cloud") "cloud_operator" else "operator"

internal fun canDeliverCall(occurredAt: Long, now: Long) =
    occurredAt >= now - 15 * 60_000 && occurredAt <= now + 10_000

class GatewayService : CallScreeningService() {
    override fun onScreenCall(details: Call.Details) {
        if (details.callDirection != Call.Details.DIRECTION_INCOMING) return
        // Respond before any encryption, disk I/O or network scheduling.
        respondToCall(details, CallResponse.Builder().build())
        val operator = preferences(this).getString(operatorKey(), null) ?: return
        if (BuildConfig.BUILD_TYPE == "cloud") CloudDesk.report(this, "Incoming call detected")
        val occurredAt = details.creationTimeMillis.takeIf { it > 0 } ?: System.currentTimeMillis()
        val number = details.handle?.takeIf { it.scheme == "tel" }?.schemeSpecificPart?.take(40)
        enqueueGatewayEvent(this,operator,occurredAt,number,false)
    }
}

internal fun enqueueGatewayEvent(context:Context,operator:String,occurredAt:Long,number:String?,test:Boolean) {
        val id = if(test) UUID.randomUUID().toString() else UUID.nameUUIDFromBytes("$operator:$occurredAt".toByteArray(Charsets.UTF_8)).toString()
        val sealed = runCatching { CallerSeal.seal(number.orEmpty()) }.getOrElse {
            CloudDesk.report(context,"Unable to queue call securely")
            return
        }
        val input = Data.Builder().putBoolean("test",test).putString("eventId", id).putString("operator", operator)
            .putLong("occurredAt", occurredAt).putString("sealedCaller", sealed).build()
        val request = OneTimeWorkRequestBuilder<GatewayDelivery>()
            .setInputData(input).addTag(queueTag(operator))
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 10, TimeUnit.SECONDS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .keepResultsForAtLeast(15, TimeUnit.MINUTES).build()
        WorkManager.getInstance(context).enqueueUniqueWork(id, ExistingWorkPolicy.KEEP, request)
}

class GatewayDelivery(context: Context, parameters: WorkerParameters) : Worker(context, parameters) {
    override fun doWork(): Result {
        val operator = inputData.getString("operator") ?: return Result.failure()
        val id = inputData.getString("eventId") ?: return Result.failure()
        val occurredAt = inputData.getLong("occurredAt", 0)
        val test = BuildConfig.BUILD_TYPE == "cloud" && inputData.getBoolean("test",false)
        if (!canDeliverCall(occurredAt, System.currentTimeMillis()) ||
            (!test && preferences(applicationContext).getString(operatorKey(), null) != operator)) return Result.failure()
        return try {
            val caller = CallerSeal.open(inputData.getString("sealedCaller") ?: return Result.failure())
            if (BuildConfig.BUILD_TYPE == "cloud") {
                return CloudDesk.deliver(applicationContext, operator, id, occurredAt, caller, runAttemptCount, test)
            }
            val payload = JSONObject().put("eventId", id).put("occurredAt", occurredAt)
                .put("phone", caller.ifBlank { null } ?: JSONObject.NULL)
            ErsClient(applicationContext, config()).call("/gateway/calls", "POST", payload, operator)
            Result.success()
        } catch (failure: ApiFailure) {
            if (failure.status == 429 || failure.status in 500..599) Result.retry() else Result.failure()
        } catch (_: IOException) {
            Result.retry()
        } catch (_: TimeoutException) {
            Result.retry()
        } catch (_: java.util.concurrent.ExecutionException) {
            if (runAttemptCount < 4) Result.retry() else Result.failure()
        } catch (_: Exception) {
            Result.failure()
        }
    }
}

private object CallerSeal {
    private const val alias = "ers-gateway-queue-v1"

    @Synchronized
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        return generator.generateKey()
    }

    fun seal(number: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val data = cipher.doFinal(number.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(cipher.iv + data, Base64.NO_WRAP)
    }

    fun open(sealed: String): String {
        val data = Base64.decode(sealed, Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, data, 0, 12))
        return cipher.doFinal(data, 12, data.size - 12).toString(Charsets.UTF_8)
    }
}
