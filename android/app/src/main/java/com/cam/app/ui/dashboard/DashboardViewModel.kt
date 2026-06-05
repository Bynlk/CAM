package com.cam.app.ui.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cam.app.data.remote.SseClient
import com.cam.app.data.repository.AgentRepository
import com.cam.app.domain.model.Agent
import com.cam.app.domain.model.AgentStatus
import com.cam.app.util.PreferencesManager
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class DashboardViewModel @Inject constructor(
    private val agentRepository: AgentRepository,
    private val sseClient: SseClient,
    private val preferencesManager: PreferencesManager
) : ViewModel() {

    val agents: StateFlow<List<Agent>> = agentRepository.getAgents()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _connectionState = MutableStateFlow(SseClient.ConnectionState.DISCONNECTED)
    val connectionState: StateFlow<SseClient.ConnectionState> = _connectionState.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    init {
        viewModelScope.launch {
            agentRepository.refreshAgents()
            connectSse()
        }
        observeAgentUpdates()
    }

    private fun connectSse() {
        val url = preferencesManager.serverUrl
        val token = preferencesManager.token
        if (url.isNotEmpty() && token.isNotEmpty()) {
            sseClient.connect(url, token)
            viewModelScope.launch {
                sseClient.connectionState.collect { _connectionState.value = it }
            }
        }
    }

    private fun observeAgentUpdates() {
        viewModelScope.launch {
            sseClient.agentUpdates.collect { dto ->
                agentRepository.refreshAgents()
            }
        }
    }

    fun refresh() {
        viewModelScope.launch {
            _isLoading.value = true
            try {
                agentRepository.refreshAgents()
            } catch (e: Exception) {
                _error.value = "刷新失败: ${e.message}"
            }
            _isLoading.value = false
        }
    }

    fun clearError() {
        _error.value = null
    }

    // Note: SSE client lifecycle is managed at Application level,
    // not disconnected here to avoid killing shared connection.
}
