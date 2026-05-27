package com.cam.app.ui.monitor

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.cam.app.data.remote.SseClient
import com.cam.app.data.remote.dto.MessageDto
import com.cam.app.data.repository.AgentRepository
import com.cam.app.data.repository.MessageRepository
import com.cam.app.domain.model.Agent
import com.cam.app.domain.model.Message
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
class MonitorViewModel @Inject constructor(
    savedStateHandle: SavedStateHandle,
    private val agentRepository: AgentRepository,
    private val messageRepository: MessageRepository,
    private val sseClient: SseClient,
    private val preferencesManager: PreferencesManager
) : ViewModel() {

    private val agentId: String = savedStateHandle["agentId"] ?: ""

    val messages: StateFlow<List<Message>> = messageRepository.getMessages(agentId)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _agent = MutableStateFlow<Agent?>(null)
    val agent: StateFlow<Agent?> = _agent.asStateFlow()

    init {
        viewModelScope.launch {
            _agent.value = agentRepository.getAgent(agentId)
            loadHistory()
        }
        observeSse()
    }

    private suspend fun loadHistory() {
        try {
            val response = com.cam.app.data.remote.ApiService::class.java.let { null }
            // Load from Room - messages flow already handles this
        } catch (_: Exception) {}
    }

    private fun observeSse() {
        viewModelScope.launch {
            sseClient.messages.collect { event ->
                when (event) {
                    is SseClient.SseEvent.Message -> {
                        val dto = event.dto
                        if (dto.agentId == agentId) {
                            messageRepository.insertMessage(dto.toDomain())
                        }
                    }
                }
            }
        }
        viewModelScope.launch {
            sseClient.agentUpdates.collect { dto ->
                if (dto.id == agentId) {
                    _agent.value = agentRepository.getAgent(agentId)
                }
            }
        }
    }

    private fun MessageDto.toDomain() = Message(
        id = id,
        agentId = agentId,
        eventType = eventType,
        content = content,
        toolName = toolName,
        toolInput = toolInput,
        toolResult = toolResult,
        timestamp = timestamp,
        truncated = truncated != 0
    )
}
