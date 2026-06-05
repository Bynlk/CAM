package com.cam.app.di

import android.content.Context
import android.util.Log
import androidx.room.Room
import com.cam.app.BuildConfig
import com.cam.app.data.local.AgentDao
import com.cam.app.data.local.CamDatabase
import com.cam.app.data.local.MessageDao
import com.cam.app.data.remote.ApiService
import com.cam.app.data.remote.SseClient
import com.cam.app.data.repository.AgentRepository
import com.cam.app.data.repository.MessageRepository
import com.cam.app.data.repository.impl.AgentRepositoryImpl
import com.cam.app.data.repository.impl.MessageRepositoryImpl
import com.cam.app.util.PreferencesManager
import com.google.gson.Gson
import com.google.gson.GsonBuilder
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides
    @Singleton
    fun provideGson(): Gson = GsonBuilder().create()

    @Provides
    @Singleton
    fun providePreferencesManager(@ApplicationContext context: Context): PreferencesManager =
        PreferencesManager(context)

    @Provides
    @Singleton
    fun provideOkHttpClient(preferencesManager: PreferencesManager): OkHttpClient =
        OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val original = chain.request()
                val baseUrl = preferencesManager.serverUrl.ifEmpty { "http://localhost:3900/" }.trimEnd('/')
                val newUrl = original.url.newBuilder()
                    .scheme(okhttp3.HttpUrl.parse(baseUrl)?.scheme() ?: "http")
                    .host(okhttp3.HttpUrl.parse(baseUrl)?.host() ?: "localhost")
                    .port(okhttp3.HttpUrl.parse(baseUrl)?.port() ?: 3900)
                    .build()
                val request = original.newBuilder()
                    .url(newUrl)
                    .header("Authorization", "Bearer ${preferencesManager.token}")
                    .build()
                chain.proceed(request)
            }
            .apply {
                if (BuildConfig.DEBUG) {
                    addInterceptor(HttpLoggingInterceptor().apply {
                        level = HttpLoggingInterceptor.Level.BASIC
                    })
                }
            }
            .build()

    @Provides
    @Singleton
    fun provideRetrofit(okHttpClient: OkHttpClient, gson: Gson): Retrofit =
        Retrofit.Builder()
            .baseUrl("http://localhost:3900/") // Dummy base URL, interceptor replaces it
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()

    @Provides
    @Singleton
    fun provideApiService(retrofit: Retrofit): ApiService =
        retrofit.create(ApiService::class.java)

    @Provides
    @Singleton
    fun provideSseClient(okHttpClient: OkHttpClient, gson: Gson): SseClient =
        SseClient(okHttpClient, gson)

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): CamDatabase =
        Room.databaseBuilder(context, CamDatabase::class.java, "cam.db")
            // Add migrations here before schema changes
            // .addMigrations(MIGRATION_1_2)
            .build()

    @Provides fun provideAgentDao(db: CamDatabase): AgentDao = db.agentDao()
    @Provides fun provideMessageDao(db: CamDatabase): MessageDao = db.messageDao()

    @Provides
    @Singleton
    fun provideAgentRepository(impl: AgentRepositoryImpl): AgentRepository = impl

    @Provides
    @Singleton
    fun provideMessageRepository(impl: MessageRepositoryImpl): MessageRepository = impl
}
