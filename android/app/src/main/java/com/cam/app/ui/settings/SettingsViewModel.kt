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

    fun updateServerUrl(url: String) {
        _serverUrl.value = url
    }

    fun updateToken(token: String) {
        _token.value = token
    }

    fun saveSettings(): Boolean {
        val url = _serverUrl.value.trim()
        val token = _token.value.trim()
        if (url.isEmpty() || token.isEmpty()) return false
        preferencesManager.serverUrl = url
        preferencesManager.token = token
        return true
    }
}
