package com.cam.app.data.repository

import com.cam.app.domain.model.Agent
import com.cam.app.domain.model.AgentStatus
import kotlinx.coroutines.flow.Flow

interface AgentRepository {
    fun getAgents(): Flow<List<Agent>>
    fun getAgentsByStatus(status: AgentStatus): Flow<List<Agent>>
    suspend fun getAgent(id: String): Agent?
    suspend fun refreshAgents()
    suspend fun registerAgent(id: String, name: String, projectPath: String?)
}
