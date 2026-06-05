package com.cam.app.ui.settings

import androidx.lifecycle.ViewModel
import com.cam.app.util.PreferencesManager
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject

@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val preferencesManager: PreferencesManager
) : ViewModel() {

    private val _serverUrl = MutableStateFlow(preferencesManager.serverUrl)
    val serverUrl: StateFlow<String> = _serverUrl.asStateFlow()

    private val _token = MutableStateFlow(preferencesManager.token)
    val token: StateFlow<String> = _token.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    fun updateServerUrl(url: String) {
        _serverUrl.value = url
        _error.value = null
    }

    fun updateToken(token: String) {
        _token.value = token
        _error.value = null
    }

    fun saveSettings(): Boolean {
        val url = _serverUrl.value.trim()
        val token = _token.value.trim()
        if (url.isEmpty()) {
            _error.value = "服务器地址不能为空"
            return false
        }
        if (!isValidUrl(url)) {
            _error.value = "请输入有效的 URL（如 http://192.168.1.100:3900/）"
            return false
        }
        if (token.isEmpty()) {
            _error.value = "Token 不能为空"
            return false
        }
        preferencesManager.serverUrl = url
        preferencesManager.token = token
        return true
    }

    private fun isValidUrl(url: String): Boolean {
        return url.startsWith("http://") || url.startsWith("https://")
    }
}
